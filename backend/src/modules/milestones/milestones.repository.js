import { query } from '../../db/pool.js';

// a data vai como texto AAAA-MM-DD para não mudar com o fuso horário
const FIELDS = `id, name, to_char(due_date, 'YYYY-MM-DD') AS "dueDate"`;

export async function findMilestones(productId) {
    const { rows } = await query(
        `SELECT ${FIELDS}
           FROM milestones
          WHERE product_id = $1
          ORDER BY due_date, id`,
        [productId]
    );
    return rows;
}

export async function findMilestonesWork(productId) {
    const { rows } = await query(
        `SELECT m.id, m.name,
                to_char(m.due_date, 'YYYY-MM-DD') AS "dueDate",
                (m.due_date - CURRENT_DATE) AS "daysLeft",
                COALESCE(SUM(f.story_points), 0)::int AS "totalPoints",
                COALESCE(SUM(f.story_points) FILTER (WHERE f.status = 'done'), 0)::int AS "donePoints"
           FROM milestones m
           LEFT JOIN releases r ON r.milestone_id = m.id
           LEFT JOIN features f ON f.release_id = r.id AND f.archived_at IS NULL
          WHERE m.product_id = $1
          GROUP BY m.id
          ORDER BY m.due_date, m.id`,
        [productId]
    );
    return rows;
}

export async function findPace(productId) {
    const { rows } = await query(
        `SELECT COUNT(*)::int AS "closedSprints",
                COALESCE(AVG(done.points), 0)::float AS "pointsPerSprint",
                COALESCE(AVG(s.end_date - s.start_date + 1), 0)::float AS "sprintDays"
           FROM sprints s
           CROSS JOIN LATERAL (
                SELECT COALESCE(SUM(f.story_points), 0) AS points
                  FROM features f
                 WHERE f.sprint_id = s.id AND f.status = 'done'
           ) done
          WHERE s.product_id = $1 AND s.end_date < CURRENT_DATE`,
        [productId]
    );
    return rows[0];
}

export async function findMilestone(productId, milestoneId) {
    const { rows } = await query(
        `SELECT ${FIELDS}
           FROM milestones
          WHERE id = $1 AND product_id = $2`,
        [milestoneId, productId]
    );
    return rows[0] ?? null;
}

export async function createMilestone(productId, name, dueDate) {
    const { rows } = await query(
        `INSERT INTO milestones (product_id, name, due_date)
         VALUES ($1, $2, $3)
         RETURNING ${FIELDS}`,
        [productId, name, dueDate]
    );
    return rows[0];
}

export async function updateMilestone(milestoneId, name, dueDate) {
    const { rows } = await query(
        `UPDATE milestones
            SET name = $1, due_date = $2
          WHERE id = $3
         RETURNING ${FIELDS}`,
        [name, dueDate, milestoneId]
    );
    return rows[0];
}

// as releases ligadas a esta milestone ficam sem milestone
export async function deleteMilestone(milestoneId) {
    await query('DELETE FROM milestones WHERE id = $1', [milestoneId]);
}