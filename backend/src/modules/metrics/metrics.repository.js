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
          WHERE f.product_id = $1
          GROUP BY f.id, r.created_at
         HAVING r.created_at IS NOT NULL
             OR COUNT(*) FILTER (WHERE c.to_status = 'in_progress') > 0
          ORDER BY f.id`,
        [productId]
    );
    return rows;
}
