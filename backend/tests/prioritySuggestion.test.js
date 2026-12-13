import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { api, as, login, users } from './helpers.js';
import { query } from '../src/db/pool.js';
import { mockControl } from '../src/ai/mock.js';

describe('Sugestões de priorização por IA', () => {
    let pm, projectManager, developer, customer, original;
    const suggestion = (productId) => `/api/products/${productId}/backlog/suggestion`;
    const order = '/api/products/1/backlog/order';
    const backlogIds = async () => (await as(pm).get('/api/products/1/backlog')).body.map((f) => Number(f.id));
    const expectedOrder = [4, 3, 2, 5, 13, 9, 14, 6];

    beforeAll(async () => {
        pm = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
        const { rows } = await query('SELECT id, backlog_position, impact, effort FROM features WHERE product_id = 1');
        original = rows;
    });

    afterAll(async () => {
        mockControl.mode = 'ok';
        for (const row of original) {
            await query(
                'UPDATE features SET backlog_position = $1, impact = $2, effort = $3 WHERE id = $4',
                [row.backlog_position, row.impact, row.effort, row.id]
            );
        }
    });

    it('mostra uma ordem sugerida com impacto e esforço e explica a posição de cada funcionalidade', async () => {
        const res = await as(pm).post(suggestion(1));
        expect(res.status).toBe(200);
        const ids = res.body.map((f) => Number(f.id));
        expect(ids.filter((id) => expectedOrder.includes(id))).toEqual(expectedOrder);
        const sales = res.body.find((f) => Number(f.id) === 2);
        expect(sales.title).toBe('Painel de previsão de vendas');
        expect(sales.impact).toBe(9);
        expect(sales.effort).toBe(7);
        expect(sales.currentImpact).toBe(9);
        expect(sales.reason).toBe('Impacto 9 e esforço 7.');
        expect(ids).toContain(1);
        expect(ids).toContain(7);
    });

    it('uma funcionalidade fica sempre depois daquelas de que depende', async () => {
        const res = await as(pm).post(suggestion(1));
        const ids = res.body.map((f) => Number(f.id));
        expect(res.body.find((f) => Number(f.id) === 3).dependsOn).toEqual(['4']);
        expect(ids.indexOf(4)).toBeLessThan(ids.indexOf(3));
        expect(ids.indexOf(3)).toBeLessThan(ids.indexOf(2));
        expect(ids.indexOf(5)).toBeLessThan(ids.indexOf(13));
    });

    it('recusar a sugestão mantém a ordem atual do backlog', async () => {
        const before = await backlogIds();
        await as(pm).post(suggestion(1));
        expect(await backlogIds()).toEqual(before);
    });

    it('aceitar a sugestão guarda a ordem, o impacto e o esforço', async () => {
        const before = await backlogIds();
        const items = (await as(pm).post(suggestion(1))).body.map((f) => ({ id: f.id, impact: f.impact, effort: f.effort }));
        items[0].impact = 10;
        const res = await as(pm).put(order).send({ items });
        expect(res.status).toBe(200);
        const suggested = items.map((item) => Number(item.id));
        const after = res.body.map((f) => Number(f.id));
        expect(after.slice(0, suggested.length)).toEqual(suggested);
        expect(after.slice(suggested.length)).toEqual(before.filter((id) => !suggested.includes(id)));
        expect(res.body[0].impact).toBe(10);
    });

    it('aceitar com ids repetidos, de outro produto ou valores fora de 1 a 10 dá erro e nada muda', async () => {
        const before = await backlogIds();
        const repeated = await as(pm).put(order).send({ items: [{ id: 2, impact: 5, effort: 5 }, { id: 2, impact: 5, effort: 5 }] });
        expect(repeated.status).toBe(400);
        expect(repeated.body.field).toBe('items');
        const foreign = await as(pm).put(order).send({ items: [{ id: 999999, impact: 5, effort: 5 }] });
        expect(foreign.status).toBe(400);
        const outOfRange = await as(pm).put(order).send({ items: [{ id: 2, impact: 11, effort: 5 }] });
        expect(outOfRange.status).toBe(400);
        expect(await backlogIds()).toEqual(before);
    });

    it('com o backlog vazio avisa que não há dados suficientes', async () => {
        const res = await as(projectManager).post(suggestion(2));
        expect(res.status).toBe(400);
        expect(res.body.error).toContain('Não há dados suficientes');
    });

    it('sem impacto e esforço nas funcionalidades a IA estima os valores de cada uma', async () => {
        const otherPm = await login('joana.pires@exemplo.pt');
        const res = await as(otherPm).post(suggestion(4));
        expect(res.status).toBe(200);
        expect(res.body.map((f) => Number(f.id))).toEqual(expect.arrayContaining([15, 16, 17, 18, 19, 20, 21]));
        expect(res.body.every((f) => f.currentImpact === null && f.impact >= 1 && f.effort >= 1)).toBe(true);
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
            expect((await as(token).put(order).send({ items: [{ id: 2, impact: 5, effort: 5 }] })).status).toBe(403);
        }
        expect((await api.post(suggestion(1))).status).toBe(401);
    });
});
