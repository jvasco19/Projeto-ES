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

const FIELDS = `id, name, description, color, link_token AS "linkToken"`;

export async function findProduct(productId) {
    const { rows } = await query(
        `SELECT ${FIELDS},
                (SELECT COUNT(*)::int FROM product_members m
                  WHERE m.product_id = p.id AND m.role = 'customer') AS customers
           FROM products p
          WHERE id = $1`,
        [productId]
    );
    return rows[0] ?? null;
}

export async function updateProduct(productId, name, description) {
    const { rows } = await query(
        `UPDATE products
            SET name = $1, description = $2
          WHERE id = $3
         RETURNING ${FIELDS}`,
        [name, description, productId]
    );
    return rows[0];
}

export async function updateLinkToken(productId, linkToken) {
    const { rows } = await query(
        `UPDATE products
            SET link_token = $1
          WHERE id = $2
         RETURNING ${FIELDS}`,
        [linkToken, productId]
    );
    return rows[0];
}

export async function findByLinkToken(linkToken) {
    const { rows } = await query(
        `SELECT id, name, description, color
           FROM products
          WHERE link_token = $1`,
        [linkToken]
    );
    return rows[0] ?? null;
}

export async function findRole(productId, userId) {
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
