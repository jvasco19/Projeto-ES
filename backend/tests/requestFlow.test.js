import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users, dayFromToday } from './helpers.js';
import { query } from '../src/db/pool.js';

describe('Percurso do pedido, da aprovação à entrega', () => {
    let projectManager, pm, developer, customer, base, requestId, featureId;
    const story = { role: 'cliente', goal: 'exportar faturas', benefit: 'enviar à contabilidade' };
    const myRequest = async () => (await as(customer).get(`/api/me/requests/${requestId}`)).body;

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        pm = await login(users.productManager);
        developer = await login(users.developer);
        customer = await login(users.otherCustomer);

        const product = (await as(projectManager).post('/api/products').send({ name: 'Produto do percurso' })).body;
        base = `/api/products/${product.id}`;
        await as(projectManager).post(`${base}/members`).send({ email: users.productManager, role: 'product_manager' });
        const teamId = (await as(projectManager).post(`${base}/teams`).send({ name: 'Core', capacity: 40 })).body.id;
        await as(projectManager).post(`${base}/members`).send({ email: users.developer, role: 'developer', teamId });
        await as(customer).post(`/api/links/${product.linkToken}/follow`);

        requestId = (await as(customer).post(`${base}/requests`)
            .send({ title: 'Exportar faturas', description: 'Preciso de exportar as faturas do mês', category: 'reports' })).body.id;
        await as(pm).post(`${base}/triage/${requestId}/review`);
    });

    it('não se cria a User Story de uma funcionalidade cujo pedido ainda não foi aprovado', async () => {
        const { rows } = await query(
            'INSERT INTO features (product_id, request_id, title) VALUES ($1, $2, $3) RETURNING id',
            [Number(base.split('/').pop()), requestId, 'Ainda em análise']
        );
        const res = await as(pm).post(`${base}/features/${rows[0].id}/story`).send(story);
        expect(res.status).toBe(409);
        expect((await as(pm).get(`${base}/features/${rows[0].id}/story`)).body.story).toBeNull();
        await query('DELETE FROM features WHERE id = $1', [rows[0].id]);
    });

    it('aprovar o pedido põe-no no fim do Product Backlog, ligado ao pedido', async () => {
        const res = await as(pm).post(`${base}/triage/${requestId}/approve`);
        expect(res.status).toBe(200);

        const backlog = (await as(pm).get(`${base}/backlog`)).body;
        const feature = backlog.find((f) => f.title === 'Exportar faturas');
        expect(feature.position).toBe(backlog.length);
        featureId = feature.id;

        const origin = await as(pm).get(`${base}/features/${featureId}/story`);
        expect(Number(origin.body.request.id)).toBe(Number(requestId));
        expect((await myRequest()).status).toBe('approved');
    });

    it('a User Story é criada a partir do pedido aprovado e fica ligada a ele', async () => {
        const res = await as(pm).post(`${base}/features/${featureId}/story`).send(story);
        expect(res.status).toBe(201);
        expect(Number(res.body.request.id)).toBe(Number(requestId));
        expect(res.body.story.goal).toBe('exportar faturas');
    });

    it('quando a funcionalidade entra numa release, o cliente vê o pedido como planeado', async () => {
        const release = (await as(projectManager).post(`${base}/releases`)
            .send({ name: 'v1.0', startDate: dayFromToday(1), endDate: dayFromToday(30) })).body;
        await as(projectManager).post(`${base}/releases/${release.id}/features`).send({ featureId });

        const request = await myRequest();
        expect(request.status).toBe('planned');
        expect(request.timeline.find((t) => t.status === 'planned').date).toBeTruthy();
    });

    it('quando a funcionalidade é concluída, o cliente vê o pedido como entregue', async () => {
        const teams = (await as(projectManager).get(`${base}/teams`)).body;
        await as(projectManager).patch(`${base}/features/${featureId}/team`).send({ teamId: teams[0].id });
        await as(developer).patch(`${base}/features/${featureId}/estimate`).send({ storyPoints: 3 });
        for (const status of ['in_progress', 'in_review', 'done']) {
            const res = await as(developer).patch(`${base}/features/${featureId}/status`).send({ status });
            expect(res.status).toBe(200);
        }

        const request = await myRequest();
        expect(request.status).toBe('delivered');
        expect(request.timeline.map((t) => Boolean(t.date))).toEqual([true, true, true, true, true]);
    });

    it('os indicadores do produto contam o pedido como aprovado e entregue', async () => {
        const res = await as(pm).get(`${base}/metrics/requests`);
        expect(res.body.received).toBe(1);
        expect(res.body.origin).toEqual({ customers: 1, team: 0 });
        expect(res.body.months.at(-1)).toMatchObject({ received: 1, approved: 1, rejected: 0 });
        expect(res.body.delivered).toBe(1);
        expect(res.body.deliveredPercentage).toBe(100);
    });
});
