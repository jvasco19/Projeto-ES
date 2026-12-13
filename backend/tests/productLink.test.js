import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Link do produto para os clientes', () => {
    let productManager, customer, product;

    beforeAll(async () => {
        productManager = await login(users.productManager);
        customer = await login(users.otherCustomer);
        product = (await as(productManager).post('/api/products').send({ name: 'Produto com link' })).body;
    });

    it('a equipa vê o link nos seus produtos e os clientes não', async () => {
        const me = await as(productManager).get('/api/auth/me');
        const mine = me.body.products.find((p) => Number(p.id) === Number(product.id));
        expect(mine.linkToken).toBe(product.linkToken);

        const atlas = (await as(customer).get('/api/auth/me')).body.products[0];
        expect(atlas.role).toBe('customer');
        expect(atlas.linkToken).toBeNull();
    });

    it('qualquer pessoa vê o nome do produto do link, sem sessão', async () => {
        const res = await api.get(`/api/links/${product.linkToken}`);
        expect(res.status).toBe(200);
        expect(res.body.name).toBe('Produto com link');
        expect(Number(res.body.id)).toBe(Number(product.id));
    });

    it('um link que não existe dá 404', async () => {
        expect((await api.get('/api/links/xyz-000000')).status).toBe(404);
        expect((await as(customer).post('/api/links/xyz-000000/follow')).status).toBe(404);
    });

    it('entrar pelo link torna o utilizador cliente do produto e pode enviar pedidos', async () => {
        const res = await as(customer).post(`/api/links/${product.linkToken}/follow`);
        expect(res.status).toBe(201);
        expect(res.body.role).toBe('customer');

        const me = await as(customer).get('/api/auth/me');
        expect(me.body.products.map((p) => Number(p.id))).toContain(Number(product.id));

        const request = await as(customer).post(`/api/products/${product.id}/requests`)
            .send({ title: 'Exportar dados', description: 'Preciso de exportar', category: 'reports' });
        expect(request.status).toBe(201);
    });

    it('entrar outra vez não muda nada', async () => {
        const res = await as(customer).post(`/api/links/${product.linkToken}/follow`);
        expect(res.status).toBe(200);
        expect(res.body.role).toBe('customer');
    });

    it('um membro da equipa que abre o link mantém o seu papel', async () => {
        const res = await as(productManager).post(`/api/links/${product.linkToken}/follow`);
        expect(res.body.role).toBe('product_manager');
    });

    it('entrar pelo link precisa de sessão', async () => {
        expect((await api.post(`/api/links/${product.linkToken}/follow`)).status).toBe(401);
    });
});
