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
        `SELECT c.id, c.parent_id AS "parentId", c.body, c.author_id AS "authorId", u.name AS "authorName",
                c.is_official AS "isOfficial", c.created_at AS "createdAt"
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
        `SELECT id, parent_id AS "parentId", author_id AS "authorId"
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

export async function createComment(featureId, authorId, parentId, body, mentionedIds) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `INSERT INTO comments (feature_id, author_id, parent_id, body)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
            [featureId, authorId, parentId, body]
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

// só há uma decisão oficial por funcionalidade: tira a anterior e fixa a nova
export async function setOfficial(featureId, commentId) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query(
            'UPDATE comments SET is_official = false WHERE feature_id = $1 AND is_official',
            [featureId]
        );
        await client.query('UPDATE comments SET is_official = true WHERE id = $1', [commentId]);
        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

export async function clearOfficial(commentId) {
    await query('UPDATE comments SET is_official = false WHERE id = $1', [commentId]);
}