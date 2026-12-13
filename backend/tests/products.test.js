import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Definições do produto e link para os clientes', () => {
    let owner, projectManager, developer, customer, product;

    beforeAll(async () => {
        owner = await login(users.developer);
        projectManager = await login(users.projectManager);
        developer = await login(users.otherTeamDeveloper);
        customer = await login(users.otherCustomer);

        const created = await as(owner).post('/api/products').send({ name: 'Produto Definições', description: 'Antes' });
        product = created.body;
        await as(owner).post(`/api/products/${product.id}/members`).send({ email: users.projectManager, role: 'project_manager' });
        await as(owner).post(`/api/products/${product.id}/members`).send({ email: users.otherTeamDeveloper, role: 'developer' });
    });

    it('a equipa vê os dados e o link do produto', async () => {
        const res = await as(developer).get(`/api/products/${product.id}`);
        expect(res.status).toBe(200);
        expect(res.body.name).toBe('Produto Definições');
        expect(res.body.linkToken).toBe(product.linkToken);
        expect(res.body.customers).toBe(0);
    });

    it('um cliente não vê as definições', async () => {
        const res = await as(await login(users.customer)).get('/api/products/1');
        expect(res.status).toBe(403);
    });

    it('o Product Manager muda o nome e a descrição', async () => {
        const res = await as(owner).patch(`/api/products/${product.id}`).send({ name: 'Produto Renomeado', description: '' });
        expect(res.status).toBe(200);
        expect(res.body.name).toBe('Produto Renomeado');
        expect(res.body.description).toBeNull();
    });

    it('o nome não pode ficar vazio', async () => {
        const res = await as(projectManager).patch(`/api/products/${product.id}`).send({ name: '  ' });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('name');
    });

    it('um developer não muda as definições nem o link', async () => {
        expect((await as(developer).patch(`/api/products/${product.id}`).send({ name: 'X' })).status).toBe(403);
        expect((await as(developer).post(`/api/products/${product.id}/link`)).status).toBe(403);
    });

    it('qualquer pessoa vê o produto pelo link, mesmo sem sessão', async () => {
        const res = await api.get(`/api/links/${product.linkToken}`);
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(product.id);
        expect(res.body.linkToken).toBeUndefined();
    });

    it('um link que não existe dá 404', async () => {
        const res = await api.get('/api/links/xxx-000000');
        expect(res.status).toBe(404);
    });

    it('seguir pelo link precisa de sessão', async () => {
        const res = await api.post(`/api/links/${product.linkToken}/follow`);
        expect(res.status).toBe(401);
    });

    it('um cliente começa a seguir o produto pelo link', async () => {
        const res = await as(customer).post(`/api/links/${product.linkToken}/follow`);
        expect(res.status).toBe(201);
        expect(res.body.role).toBe('customer');

        const again = await as(customer).post(`/api/links/${product.linkToken}/follow`);
        expect(again.status).toBe(200);

        const me = await as(customer).get('/api/auth/me');
        expect(me.body.products.some((p) => p.id === product.id && p.role === 'customer')).toBe(true);
        expect((await as(owner).get(`/api/products/${product.id}`)).body.customers).toBe(1);
    });

    it('quem já é da equipa mantém o papel ao abrir o link', async () => {
        const res = await as(developer).post(`/api/links/${product.linkToken}/follow`);
        expect(res.status).toBe(200);
        expect(res.body.role).toBe('developer');
    });

    it('um link novo substitui o antigo', async () => {
        const res = await as(projectManager).post(`/api/products/${product.id}/link`);
        expect(res.status).toBe(200);
        expect(res.body.linkToken).not.toBe(product.linkToken);
        expect((await api.get(`/api/links/${product.linkToken}`)).status).toBe(404);
        expect((await api.get(`/api/links/${res.body.linkToken}`)).status).toBe(200);
    });
});
