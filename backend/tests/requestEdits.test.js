import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('O cliente edita ou retira um pedido', () => {
    let customer, otherCustomer, pm, productId;

    async function newRequest(title) {
        const res = await as(customer).post(`/api/products/${productId}/requests`)
            .send({ title, description: 'Descrição original', category: 'usability' });
        return res.body.id;
    }

    beforeAll(async () => {
        customer = await login(users.customer);
        otherCustomer = await login(users.otherCustomer);
        pm = await login(users.productManager);
        const projectManager = await login(users.projectManager);
        const product = (await as(projectManager).post('/api/products').send({ name: 'Produto dos pedidos' })).body;
        productId = product.id;
        await as(projectManager).post(`/api/products/${productId}/members`).send({ email: users.productManager, role: 'product_manager' });
        await as(customer).post(`/api/links/${product.linkToken}/follow`);
        await as(otherCustomer).post(`/api/links/${product.linkToken}/follow`);
    });

    it('o autor edita um pedido ainda por analisar', async () => {
        const id = await newRequest('Pedido para editar');
        const res = await as(customer).patch(`/api/requests/${id}`).send({ title: ' Título novo ', description: 'Descrição nova' });
        expect(res.status).toBe(200);
        expect(res.body.title).toBe('Título novo');

        const detail = await as(customer).get(`/api/me/requests/${id}`);
        expect(detail.body.title).toBe('Título novo');
        expect(detail.body.description).toBe('Descrição nova');
    });

    it('o título e a descrição são obrigatórios', async () => {
        const id = await newRequest('Pedido incompleto');
        const noTitle = await as(customer).patch(`/api/requests/${id}`).send({ title: '', description: 'x' });
        expect(noTitle.status).toBe(400);
        expect(noTitle.body.field).toBe('title');
        const noDescription = await as(customer).patch(`/api/requests/${id}`).send({ title: 'x', description: ' ' });
        expect(noDescription.body.field).toBe('description');
    });

    it('outro cliente não edita nem retira o pedido', async () => {
        const id = await newRequest('Pedido de outra pessoa');
        expect((await as(otherCustomer).patch(`/api/requests/${id}`).send({ title: 'x', description: 'y' })).status).toBe(403);
        expect((await as(otherCustomer).delete(`/api/requests/${id}`)).status).toBe(403);
    });

    it('depois de a equipa começar a análise, o pedido já não muda', async () => {
        const id = await newRequest('Pedido em análise');
        const review = await as(pm).post(`/api/products/${productId}/triage/${id}/review`);
        expect(review.status).toBe(200);
        expect((await as(customer).patch(`/api/requests/${id}`).send({ title: 'x', description: 'y' })).status).toBe(409);
        expect((await as(customer).delete(`/api/requests/${id}`)).status).toBe(409);
    });

    it('o autor retira um pedido por analisar e ele desaparece', async () => {
        const id = await newRequest('Pedido para retirar');
        const res = await as(customer).delete(`/api/requests/${id}`);
        expect(res.status).toBe(204);
        expect((await as(customer).get(`/api/me/requests/${id}`)).status).toBe(404);
        const mine = await as(customer).get('/api/me/requests');
        expect(mine.body.map((r) => r.id)).not.toContain(id);
    });

    it('um pedido que não existe dá 404', async () => {
        expect((await as(customer).delete('/api/requests/999999')).status).toBe(404);
    });
});
