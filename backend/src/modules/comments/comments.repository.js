import { pool, query } from '../../db/pool.js';

// funcionalidade do produto e o id da sua user story (null se ainda não tiver)
export async function findFeature(productId, featureId) {
    const { rows } = await query(
        `SELECT f.id, s.id AS "storyId"
         FROM features f
         LEFT JOIN user_stories s ON s.feature_id = f.id
         WHERE f.id = $1 AND f.product_id = $2`,
        [featureId, productId]
    );
    return rows[0] ?? null;
}

export async function findComments(featureId) {
    const { rows } = await query(
        `SELECT c.id, c.body, c.author_id AS "authorId", u.name AS "authorName", c.created_at AS "createdAt"
         FROM comments c
         JOIN users u ON u.id = c.author_id
         WHERE c.feature_id = $1
         ORDER BY c.created_at, c.id`,
        [featureId]
    );
    return rows;
}

export async function findComment(featureId, commentId) {
    const { rows } = await query(
        `SELECT id, author_id AS "authorId"
         FROM comments
         WHERE id = $1 AND feature_id = $2`,
        [commentId, featureId]
    );
    return rows[0] ?? null;
}

// a equipa do produto, sem os clientes (quem pode ser mencionado)
export async function findTeamMembers(productId) {
    const { rows } = await query(
        `SELECT u.id, u.name
         FROM product_members m
         JOIN users u ON u.id = m.user_id
         WHERE m.product_id = $1 AND m.role <> 'customer'`,
        [productId]
    );
    return rows;
}

// guarda o comentário e as menções juntos
export async function createComment(featureId, authorId, body, mentionedIds) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `INSERT INTO comments (feature_id, author_id, body)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [featureId, authorId, body]
        );
        for (const userId of mentionedIds) {
            await client.query(
                'INSERT INTO comment_mentions (comment_id, user_id) VALUES ($1, $2)',
                [rows[0].id, userId]
            );
        }
        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

export async function deleteComment(commentId) {
    await query('DELETE FROM comments WHERE id = $1', [commentId]);
}