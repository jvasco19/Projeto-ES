import { transaction } from '../../db/pool.js';

export async function createWithOwner({ name, description, linkToken }, userId) {
    return transaction(async (client) => {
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
        return { ...rows[0], role: 'project_manager' };
    });
}