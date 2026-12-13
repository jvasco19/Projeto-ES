import { query } from '../../db/pool.js';

const SPRINT_SELECT = `
    SELECT s.id, s.name, s.goal, s.capacity,
           to_char(s.start_date, 'YYYY-MM-DD') AS "startDate",
           to_char(s.end_date, 'YYYY-MM-DD')   AS "endDate",
           CASE WHEN CURRENT_DATE < s.start_date THEN 'planned'
                WHEN CURRENT_DATE > s.end_date   THEN 'closed'
                ELSE 'active' END              AS "state",
           (SELECT COALESCE(SUM(f.story_points), 0)::int
              FROM features f WHERE f.sprint_id = s.id) AS "committed"
      FROM sprints s`;

export async function findSprints(productId) {
    const { rows } = await query(
        `${SPRINT_SELECT}
          WHERE s.product_id = $1
          ORDER BY s.start_date, s.id`,
        [productId]
    );
    return rows;
}

export async function findSprint(productId, sprintId) {
    const { rows } = await query(
        `${SPRINT_SELECT}
          WHERE s.product_id = $1 AND s.id = $2`,
        [productId, sprintId]
    );
    return rows[0] ?? null;
}

export async function findSprintFeatures(sprintId) {
    const { rows } = await query(
        `SELECT f.id, f.title, f.status,
                f.story_points AS "storyPoints",
                t.name         AS "teamName",
                u.name         AS "assigneeName"
           FROM features f
           LEFT JOIN teams t ON t.id = f.team_id
           LEFT JOIN users u ON u.id = f.assignee_id
          WHERE f.sprint_id = $1
          ORDER BY f.backlog_position NULLS LAST, f.id`,
        [sprintId]
    );
    return rows;
}

export async function findCandidates(productId, sprintId) {
    const { rows } = await query(
        `SELECT f.id, f.title, f.status,
                f.story_points AS "storyPoints",
                f.sprint_id    AS "sprintId",
                s.name         AS "sprintName"
           FROM features f
           LEFT JOIN sprints s ON s.id = f.sprint_id
          WHERE f.product_id = $1
            AND f.status <> 'done'
            AND f.archived_at IS NULL
            AND f.sprint_id IS DISTINCT FROM $2
          ORDER BY f.backlog_position NULLS LAST, f.id`,
        [productId, sprintId]
    );
    return rows;
}

export async function findFeature(productId, featureId) {
    const { rows } = await query(
        `SELECT f.id, f.title, f.status,
                f.story_points AS "storyPoints",
                f.sprint_id    AS "sprintId",
                s.name         AS "sprintName",
                COALESCE(CURRENT_DATE > s.end_date, false) AS "sprintClosed"
           FROM features f
           LEFT JOIN sprints s ON s.id = f.sprint_id
          WHERE f.id = $1 AND f.product_id = $2 AND f.archived_at IS NULL`,
        [featureId, productId]
    );
    return rows[0] ?? null;
}

export async function setSprint(featureId, sprintId) {
    await query(
        'UPDATE features SET sprint_id = $1, updated_at = now() WHERE id = $2',
        [sprintId, featureId]
    );
}

// o próprio sprint não conta quando se está a editar
export async function findOverlap(productId, startDate, endDate, exceptId) {
    const { rows } = await query(
        `SELECT name,
                to_char(start_date, 'YYYY-MM-DD') AS "startDate",
                to_char(end_date, 'YYYY-MM-DD')   AS "endDate"
           FROM sprints
          WHERE product_id = $1 AND start_date <= $3 AND end_date >= $2
            AND id IS DISTINCT FROM $4::bigint
          ORDER BY start_date
          LIMIT 1`,
        [productId, startDate, endDate, exceptId]
    );
    return rows[0] ?? null;
}

export async function createSprint(productId, { name, goal, startDate, endDate, capacity }) {
    const { rows } = await query(
        `INSERT INTO sprints (product_id, name, goal, start_date, end_date, capacity)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [productId, name, goal, startDate, endDate, capacity]
    );
    return rows[0].id;
}

export async function updateSprint(sprintId, { name, goal, startDate, endDate, capacity }) {
    await query(
        `UPDATE sprints
            SET name = $1, goal = $2, start_date = $3, end_date = $4, capacity = $5
          WHERE id = $6`,
        [name, goal, startDate, endDate, capacity, sprintId]
    );
}

// as funcionalidades do sprint ficam sem sprint
export async function deleteSprint(sprintId) {
    await query('DELETE FROM sprints WHERE id = $1', [sprintId]);
}
