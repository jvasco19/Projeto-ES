import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

// outros testes criam e decidem pedidos, por isso compara-se o antes com o depois
describe('Métricas dos pedidos', () => {
    let productManager, projectManager, developer, customer;
    const url = (productId) => `/api/products/${productId}/metrics/requests`;

    const read = async () => (await as(productManager).get(url(1))).body;
    const thisMonth = (body) => body.months.at(-1);

    async function submit(title) {
        const res = await as(customer).post('/api/products/1/requests')
            .send({ title, description: 'Descrição', category: 'reports' });
        return res.body.id;
    }

    async function decide(requestId, decision, body = {}) {
        const triage = `/api/products/1/triage/${requestId}`;
        await as(productManager).post(`${triage}/review`);
        const res = await as(productManager).post(`${triage}/${decision}`).send(body);
        expect(res.status).toBe(200);
    }

    beforeAll(async () => {
        productManager = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
    });

    it('mostra os pedidos recebidos nos últimos 6 meses e de onde vêm', async () => {
        const res = await as(productManager).get(url(1));
        expect(res.status).toBe(200);
        expect(res.body.months).toHaveLength(6);
        expect(res.body.received).toBeGreaterThan(0);
        expect(res.body.origin.customers).toBe(res.body.received);
        expect(res.body.origin.team).toBeGreaterThan(0);
    });

    it('um pedido novo conta como recebido neste mês', async () => {
        const before = await read();
        await submit('Pedido para as métricas');
        const after = await read();
        expect(after.received).toBe(before.received + 1);
        expect(thisMonth(after).received).toBe(thisMonth(before).received + 1);
        expect(after.origin.team).toBe(before.origin.team);
    });

    it('as aprovações e as rejeições contam no mês da decisão', async () => {
        const approved = await submit('Pedido a aprovar');
        const rejected = await submit('Pedido a rejeitar');
        const before = await read();
        await decide(approved, 'approve');
        await decide(rejected, 'reject', { reason: 'Fora do âmbito' });
        const after = await read();
        expect(thisMonth(after).approved).toBe(thisMonth(before).approved + 1);
        expect(thisMonth(after).rejected).toBe(thisMonth(before).rejected + 1);
    });

    it('calcula o tempo médio de resposta e a percentagem entregue', async () => {
        const body = await read();
        expect(body.avgResponseDays).toBeGreaterThan(0);
        expect(body.delivered).toBeGreaterThanOrEqual(2);
        expect(body.deliveredPercentage).toBe(Math.round(body.delivered / body.received * 100));
    });

    it('só o Product Manager vê as métricas dos pedidos', async () => {
        for (const token of [projectManager, developer, customer]) {
            const res = await as(token).get(url(1));
            expect(res.status).toBe(403);
        }
        const anonymous = await api.get(url(1));
        expect(anonymous.status).toBe(401);
    });
});
