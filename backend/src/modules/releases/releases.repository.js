import { query } from '../../db/pool.js';

const RELEASE_SELECT = `
    SELECT r.id, r.name, r.objective, r.status,
           to_char(r.start_date, 'YYYY-MM-DD') AS "startDate",
           to_char(r.end_date, 'YYYY-MM-DD')   AS "endDate",
           r.milestone_id AS "milestoneId",
           m.name         AS "milestoneName",
           (SELECT COUNT(*)::int FROM features f WHERE f.release_id = r.id) AS "featureCount",
           (SELECT COUNT(*)::int FROM features f WHERE f.release_id = r.id AND f.status = 'done') AS "deliveredCount"
      FROM releases r
      LEFT JOIN milestones m ON m.id = r.milestone_id`;

const FEATURE_SELECT = `
    SELECT f.id, f.title, f.status,
           f.story_points AS "storyPoints",
           f.release_id   AS "releaseId",
           rel.name       AS "releaseName",
           to_char(f.start_date, 'YYYY-MM-DD') AS "startDate",
           to_char(f.end_date, 'YYYY-MM-DD')   AS "endDate",
           COALESCE(f.status <> 'done' AND f.end_date < CURRENT_DATE, false) AS "late",
           t.name         AS "teamName"
      FROM features f
      LEFT JOIN releases rel ON rel.id = f.release_id
      LEFT JOIN teams t      ON t.id = f.team_id`;

export async function findReleases(productId) {
    const { rows } = await query(
        `${RELEASE_SELECT}
          WHERE r.product_id = $1
          ORDER BY r.start_date NULLS LAST, r.id`,
        [productId]
    );
    return rows;
}

export async function findRelease(productId, releaseId) {
    const { rows } = await query(
        `${RELEASE_SELECT}
          WHERE r.product_id = $1 AND r.id = $2`,
        [productId, releaseId]
    );
    return rows[0] ?? null;
}

export async function findPlannedFeatures(productId) {
    const { rows } = await query(
        `${FEATURE_SELECT}
          WHERE f.product_id = $1 AND f.release_id IS NOT NULL AND f.archived_at IS NULL
          ORDER BY f.start_date NULLS LAST, f.id`,
        [productId]
    );
    return rows;
}

export async function findCandidates(productId, releaseId) {
    const { rows } = await query(
        `${FEATURE_SELECT}
          WHERE f.product_id = $1 AND f.release_id IS DISTINCT FROM $2 AND f.archived_at IS NULL
          ORDER BY f.backlog_position NULLS LAST, f.id`,
        [productId, releaseId]
    );
    return rows;
}

export async function findFeature(productId, featureId) {
    const { rows } = await query(
        `${FEATURE_SELECT}
          WHERE f.product_id = $1 AND f.id = $2 AND f.archived_at IS NULL`,
        [productId, featureId]
    );
    return rows[0] ?? null;
}

export async function addToRelease(featureId, release) {
    await query(
        `UPDATE features
            SET release_id = $1,
                start_date = COALESCE((SELECT start_date FROM sprints WHERE id = features.sprint_id), $2::date),
                end_date   = COALESCE((SELECT end_date FROM sprints WHERE id = features.sprint_id), $3::date),
                updated_at = now()
          WHERE id = $4`,
        [release.id, release.startDate, release.endDate, featureId]
    );
}

export async function changeFeatureDates(featureId, startDate, endDate) {
    await query(
        'UPDATE features SET start_date = $1, end_date = $2, updated_at = now() WHERE id = $3',
        [startDate, endDate, featureId]
    );
}

export async function removeFromRelease(featureId) {
    await query(
        'UPDATE features SET release_id = NULL, updated_at = now() WHERE id = $1',
        [featureId]
    );
}


export async function findRoadmapItems(productId) {
    const { rows } = await query(
        `SELECT f.id, f.title,
                r.name AS "releaseName",
                CASE
                    WHEN r.status = 'done' THEN 'done'
                    WHEN r.end_date <= CURRENT_DATE + interval '3 months' THEN 'shortTerm'
                    WHEN r.end_date <= CURRENT_DATE + interval '6 months' THEN 'mediumTerm'
                    ELSE 'longTerm'
                END AS term
           FROM features f
           JOIN releases r ON r.id = f.release_id
          WHERE f.product_id = $1 AND f.archived_at IS NULL
          ORDER BY r.end_date NULLS LAST, r.id, f.start_date NULLS LAST, f.id`,
        [productId]
    );
    return rows;
}

export async function milestoneExists(productId, milestoneId) {
    const { rows } = await query(
        'SELECT 1 FROM milestones WHERE id = $1 AND product_id = $2',
        [milestoneId, productId]
    );
    return rows.length > 0;
}

export async function createRelease(productId, { name, objective, startDate, endDate, milestoneId }) {
    const { rows } = await query(
        `INSERT INTO releases (product_id, name, objective, start_date, end_date, milestone_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [productId, name, objective, startDate, endDate, milestoneId]
    );
    return rows[0].id;
}

export async function updateRelease(releaseId, { name, objective, startDate, endDate, milestoneId, status }) {
    await query(
        `UPDATE releases
            SET name = $1, objective = $2, start_date = $3, end_date = $4, milestone_id = $5, status = $6
          WHERE id = $7`,
        [name, objective, startDate, endDate, milestoneId, status, releaseId]
    );
}

// as funcionalidades da release ficam sem release
export async function deleteRelease(releaseId) {
    await query('DELETE FROM releases WHERE id = $1', [releaseId]);
}
