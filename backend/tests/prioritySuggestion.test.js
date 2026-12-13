import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { api, as, login, users } from './helpers.js';
import { query } from '../src/db/pool.js';
import { mockControl } from '../src/ai/mock.js';

describe('Sugestões de priorização por IA', () => {
    let pm, projectManager, developer, customer, original;
    const suggestion = (productId) => `/api/products/${productId}/backlog/suggestion`;
    const order = '/api/products/1/backlog/order';
    const backlogIds = async () => (await as(pm).get('/api/products/1/backlog')).body.map((f) => Number(f.id));
    const expectedOrder = [2, 5, 3, 13, 9, 4, 14, 6];

    beforeAll(async () => {
        pm = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
        const { rows } = await query('SELECT id, backlog_position FROM features WHERE product_id = 1');
        original = rows;
    });

    afterAll(async () => {
        mockControl.mode = 'ok';
        for (const row of original) {
            await query('UPDATE features SET backlog_position = $1 WHERE id = $2', [row.backlog_position, row.id]);
        }
    });

    it('mostra uma ordem sugerida e explica a posição de cada funcionalidade', async () => {
        const res = await as(pm).post(suggestion(1));
        expect(res.status).toBe(200);
        const ids = res.body.map((f) => Number(f.id));
        expect(ids.filter((id) => expectedOrder.includes(id))).toEqual(expectedOrder);
        const sales = res.body.find((f) => Number(f.id) === 2);
        expect(sales.title).toBe('Painel de previsão de vendas');
        expect(sales.reason).toBe('Impacto 9 e esforço 7.');
        expect(ids).not.toContain(1);
        expect(ids).not.toContain(7);
    });

    it('recusar a sugestão mantém a ordem atual do backlog', async () => {
        const before = await backlogIds();
        await as(pm).post(suggestion(1));
        expect(await backlogIds()).toEqual(before);
    });

    it('aceitar a sugestão atualiza a ordem do backlog e deixa as outras no fim', async () => {
        const before = await backlogIds();
        const suggested = (await as(pm).post(suggestion(1))).body.map((f) => Number(f.id));
        const res = await as(pm).put(order).send({ ids: suggested });
        expect(res.status).toBe(200);
        const after = res.body.map((f) => Number(f.id));
        expect(after.slice(0, suggested.length)).toEqual(suggested);
        expect(after.slice(suggested.length)).toEqual(before.filter((id) => !suggested.includes(id)));
    });

    it('aceitar com ids repetidos ou de outro produto dá erro e a ordem não muda', async () => {
        const before = await backlogIds();
        const repeated = await as(pm).put(order).send({ ids: [2, 2] });
        expect(repeated.status).toBe(400);
        expect(repeated.body.field).toBe('ids');
        const foreign = await as(pm).put(order).send({ ids: [999999] });
        expect(foreign.status).toBe(400);
        expect(await backlogIds()).toEqual(before);
    });

    it('com o backlog vazio avisa que não há dados suficientes', async () => {
        const res = await as(projectManager).post(suggestion(2));
        expect(res.status).toBe(400);
        expect(res.body.error).toContain('Não há dados suficientes');
    });

    it('sem impacto e esforço nas funcionalidades avisa que não há dados suficientes', async () => {
        const otherPm = await login('joana.pires@exemplo.pt');
        const res = await as(otherPm).post(suggestion(4));
        expect(res.status).toBe(400);
        expect(res.body.error).toContain('Não há dados suficientes');
    });

    it('se a IA falhar ou devolver uma ordem inválida mostra um erro', async () => {
        for (const mode of ['error', 'invalid']) {
            mockControl.mode = mode;
            try {
                const res = await as(pm).post(suggestion(1));
                expect(res.status).toBe(503);
            } finally {
                mockControl.mode = 'ok';
            }
        }
    });

    it('só o Product Manager pede e aceita sugestões', async () => {
        for (const token of [developer, customer]) {
            expect((await as(token).post(suggestion(1))).status).toBe(403);
            expect((await as(token).put(order).send({ ids: [2] })).status).toBe(403);
        }
        expect((await api.post(suggestion(1))).status).toBe(401);
    });
});
