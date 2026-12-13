import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

// o resto do link (sem sessão, 404, seguir, papel mantido) está em products.test.js
describe('Link do produto para os clientes', () => {
    let projectManager, customer, product;

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        customer = await login(users.otherCustomer);
        product = (await as(projectManager).post('/api/products').send({ name: 'Produto com link' })).body;
    });

    it('a equipa vê o link nos seus produtos e os clientes não', async () => {
        const me = await as(projectManager).get('/api/auth/me');
        const mine = me.body.products.find((p) => Number(p.id) === Number(product.id));
        expect(mine.linkToken).toBe(product.linkToken);

        const atlas = (await as(customer).get('/api/auth/me')).body.products[0];
        expect(atlas.role).toBe('customer');
        expect(atlas.linkToken).toBeNull();
    });

    it('quem segue o produto pelo link pode enviar pedidos', async () => {
        await as(customer).post(`/api/links/${product.linkToken}/follow`);
        const request = await as(customer).post(`/api/products/${product.id}/requests`)
            .send({ title: 'Exportar dados', description: 'Preciso de exportar', category: 'reports' });
        expect(request.status).toBe(201);
    });
});
