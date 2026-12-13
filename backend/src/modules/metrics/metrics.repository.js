import { query } from '../../db/pool.js';

// funcionalidades que vieram de um pedido ou que já entraram em desenvolvimento
export async function findFeatureTimes(productId) {
    const { rows } = await query(
        `SELECT f.id, f.title, f.status,
                r.created_at AS "requestedAt",
                MIN(c.changed_at) FILTER (WHERE c.to_status = 'in_progress') AS "startedAt",
                MAX(c.changed_at) FILTER (WHERE c.to_status = 'done')        AS "doneAt"
           FROM features f
           LEFT JOIN feature_requests r ON r.id = f.request_id
           LEFT JOIN feature_status_changes c ON c.feature_id = f.id
          WHERE f.product_id = $1 AND f.archived_at IS NULL
          GROUP BY f.id, r.created_at
         HAVING r.created_at IS NOT NULL
             OR COUNT(*) FILTER (WHERE c.to_status = 'in_progress') > 0
          ORDER BY f.id`,
        [productId]
    );
    return rows;
}

// cada pedido com a data da primeira decisão e se já chegou a software entregue
export async function findRequestFacts(productId) {
    const { rows } = await query(
        `SELECT to_char(r.created_at, 'YYYY-MM') AS "receivedMonth",
                r.created_at                     AS "receivedAt",
                d.to_status                      AS "decision",
                d.changed_at                     AS "decidedAt",
                to_char(d.changed_at, 'YYYY-MM') AS "decisionMonth",
                (r.status = 'delivered' OR COALESCE(f.status = 'done', false)) AS "delivered"
           FROM feature_requests r
           LEFT JOIN features f ON f.request_id = r.id
           LEFT JOIN LATERAL (
                SELECT c.to_status, c.changed_at
                  FROM request_status_changes c
                 WHERE c.request_id = r.id AND c.to_status IN ('approved', 'rejected')
                 ORDER BY c.changed_at, c.id
                 LIMIT 1
           ) d ON true
          WHERE r.product_id = $1`,
        [productId]
    );
    return rows;
}

// funcionalidades criadas diretamente pela equipa, sem pedido de um cliente
export async function countTeamFeatures(productId) {
    const { rows } = await query(
        'SELECT COUNT(*)::int AS "total" FROM features WHERE product_id = $1 AND request_id IS NULL AND archived_at IS NULL',
        [productId]
    );
    return rows[0].total;
}

export async function findLastMonths(count) {
    const { rows } = await query(
        `SELECT to_char(m, 'YYYY-MM') AS "month"
           FROM generate_series(
                    date_trunc('month', CURRENT_DATE) - make_interval(months => $1::int - 1),
                    date_trunc('month', CURRENT_DATE),
                    interval '1 month'
                ) AS m
          ORDER BY m`,
        [count]
    );
    return rows.map((row) => row.month);
}
