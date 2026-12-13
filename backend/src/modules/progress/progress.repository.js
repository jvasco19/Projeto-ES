import { query } from '../../db/pool.js';

export async function findFeatures(productId) {
    const { rows } = await query(
        `SELECT f.id, f.title, f.status,
                f.story_points AS "storyPoints",
                COALESCE(f.status <> 'done' AND f.end_date < CURRENT_DATE, false) AS "late"
           FROM features f
          WHERE f.product_id = $1 AND f.archived_at IS NULL
          ORDER BY f.backlog_position NULLS LAST, f.id`,
        [productId]
    );
    return rows;
}

export async function findStartedSprints(productId) {
    const { rows } = await query(
        `SELECT s.id, s.name,
                to_char(s.start_date, 'YYYY-MM-DD') AS "startDate",
                to_char(s.end_date, 'YYYY-MM-DD')   AS "endDate",
                to_char(CURRENT_DATE, 'YYYY-MM-DD') AS "today",
                (SELECT COALESCE(SUM(f.story_points), 0)::int
                   FROM features f WHERE f.sprint_id = s.id) AS "planned",
                (SELECT COALESCE(SUM(f.story_points), 0)::int
                   FROM features f WHERE f.sprint_id = s.id AND f.status = 'done') AS "completed"
           FROM sprints s
          WHERE s.product_id = $1 AND s.start_date <= CURRENT_DATE
          ORDER BY s.start_date, s.id`,
        [productId]
    );
    return rows;
}

export async function findSprintWork(sprintId) {
    const { rows } = await query(
        `SELECT f.id, f.status,
                COALESCE(f.story_points, 0) AS "storyPoints",
                (SELECT to_char(MAX(c.changed_at), 'YYYY-MM-DD')
                   FROM feature_status_changes c
                  WHERE c.feature_id = f.id AND c.to_status = 'done') AS "doneAt"
           FROM features f
          WHERE f.sprint_id = $1`,
        [sprintId]
    );
    return rows;
}
