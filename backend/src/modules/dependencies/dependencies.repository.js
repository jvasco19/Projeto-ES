import { query } from '../../db/pool.js';

const FEATURE_SELECT = `
    SELECT f.id, f.title, f.status,
           to_char(f.end_date, 'YYYY-MM-DD') AS "endDate",
           COALESCE(f.status <> 'done' AND f.end_date < CURRENT_DATE, false) AS "late",
           f.sprint_id  AS "sprintId",
           s.name       AS "sprintName",
           COALESCE(s.end_date < CURRENT_DATE, false) AS "sprintClosed",
           f.release_id AS "releaseId",
           r.name       AS "releaseName",
           r.status     AS "releaseStatus"
      FROM features f
      LEFT JOIN sprints s  ON s.id = f.sprint_id
      LEFT JOIN releases r ON r.id = f.release_id`;

export async function findFeature(productId, featureId) {
    const { rows } = await query(
        `${FEATURE_SELECT}
          WHERE f.product_id = $1 AND f.id = $2`,
        [productId, featureId]
    );
    return rows[0] ?? null;
}

export async function findFeatures(productId, ids) {
    const { rows } = await query(
        `${FEATURE_SELECT}
          WHERE f.product_id = $1 AND f.id = ANY($2::bigint[])
          ORDER BY f.id`,
        [productId, ids]
    );
    return rows;
}

export async function findLinks(productId) {
    const { rows } = await query(
        `SELECT d.feature_id    AS "featureId",
                d.depends_on_id AS "dependsOnId"
           FROM feature_dependencies d
           JOIN features f ON f.id = d.feature_id
          WHERE f.product_id = $1`,
        [productId]
    );
    return rows;
}

export async function findOtherFeatures(productId, featureId) {
    const { rows } = await query(
        `SELECT f.id, f.title
           FROM features f
          WHERE f.product_id = $1 AND f.id <> $2 AND f.archived_at IS NULL
          ORDER BY f.id`,
        [productId, featureId]
    );
    return rows;
}

export async function addLink(featureId, dependsOnId) {
    await query(
        'INSERT INTO feature_dependencies (feature_id, depends_on_id) VALUES ($1, $2)',
        [featureId, dependsOnId]
    );
}

export async function removeLink(featureId, dependsOnId) {
    const { rows } = await query(
        `DELETE FROM feature_dependencies
          WHERE feature_id = $1 AND depends_on_id = $2
          RETURNING feature_id`,
        [featureId, dependsOnId]
    );
    return rows.length > 0;
}
