import { pool, query } from '../../db/pool.js';

export async function createWithOwner({ name, description, linkToken }, userId) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `INSERT INTO products (name, description, color, link_token)
             VALUES ($1, $2, 'stream', $3)
             RETURNING id, name, description, color, link_token AS "linkToken"`,
            [name, description, linkToken]
        );
        await client.query(
            `INSERT INTO product_members (product_id, user_id, role)
             VALUES ($1, $2, 'project_manager')`,
            [rows[0].id, userId]
        );
        await client.query('COMMIT');
        return { ...rows[0], role: 'project_manager' };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}
export async function findByLinkToken(token) {
    const { rows } = await query(
        'SELECT id, name, description, color FROM products WHERE link_token = $1',
        [token]
    );
    return rows[0] ?? null;
}

export async function findMemberRole(productId, userId) {
    const { rows } = await query(
        'SELECT role FROM product_members WHERE product_id = $1 AND user_id = $2',
        [productId, userId]
    );
    return rows[0]?.role ?? null;
}

export async function addCustomer(productId, userId) {
    await query(
        `INSERT INTO product_members (product_id, user_id, role)
         VALUES ($1, $2, 'customer')
         ON CONFLICT DO NOTHING`,
        [productId, userId]
    );
}
