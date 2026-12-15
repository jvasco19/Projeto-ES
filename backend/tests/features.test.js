import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('Estados das funcionalidades', () => {
    let developer;

    beforeAll(async () => {
        developer = await login(users.developer);
    });

    it('o board devolve as funcionalidades do produto', async () => {
        const res = await as(developer).get('/api/products/1/board');
        expect(res.status).toBe(200);
        expect(res.body.features.length).toBeGreaterThan(0);
        const sprints = (await as(developer).get('/api/products/1/sprints')).body;
        const active = sprints.find((s) => s.state === 'active');
        const inSprint = res.body.features.filter((f) => String(f.sprintId) === String(active.id));
        expect(inSprint.length).toBeGreaterThan(0);
        expect(inSprint.length).toBeLessThan(res.body.features.length);
    });

    it('passa ao estado seguinte e regista o autor', async () => {
        const res = await as(developer).patch('/api/products/1/features/2/status').send({ status: 'in_review' });
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('in_review');
        expect(res.body.statusLog[0].changedBy).toBe('Rui Matos');
    });

    it('não deixa saltar estados', async () => {
        const res = await as(developer).patch('/api/products/1/features/1/status').send({ status: 'todo' });
        expect(res.status).toBe(400);
    });

    it('não muda o estado de uma funcionalidade de outra equipa', async () => {
        const res = await as(developer).patch('/api/products/1/features/5/status').send({ status: 'in_progress' });
        expect(res.status).toBe(403);
    });

    it('o detalhe traz a release e o objetivo', async () => {
        const res = await as(developer).get('/api/products/1/features/3');
        expect(res.status).toBe(200);
        expect(res.body.releaseName).toBe('v3.0');
        expect(res.body.releaseObjective).toBeTruthy();
    });
});
describe('Quem mexe no cartão', () => {
    let pm, projectManager, developer, otherDeveloper, base, featureId, teamId, developerId, pmId;

    beforeAll(async () => {
        pm = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        otherDeveloper = await login(users.otherTeamDeveloper);
        pmId = (await as(pm).get('/api/auth/me')).body.user.id;

        const product = (await as(projectManager).post('/api/products').send({ name: 'Produto do board' })).body;
        base = `/api/products/${product.id}`;
        await as(projectManager).post(`${base}/members`).send({ email: users.productManager, role: 'product_manager' });
        teamId = (await as(projectManager).post(`${base}/teams`).send({ name: 'Core', capacity: 40 })).body.id;
        developerId = (await as(projectManager).post(`${base}/members`).send({ email: users.developer, role: 'developer', teamId })).body.id;
        await as(projectManager).post(`${base}/members`).send({ email: users.otherTeamDeveloper, role: 'developer' });
        await as(projectManager).patch(`${base}/members/${pmId}`).send({ teamId });

        featureId = (await as(pm).post(`${base}/features`).send({ title: 'Exportar PDF', description: 'x' })).body.id;
        await as(projectManager).patch(`${base}/features/${featureId}/team`).send({ teamId });
        // sem story points não sai de Por fazer
        await as(developer).patch(`${base}/features/${featureId}/estimate`).send({ storyPoints: 3 });
    });

    it('só um developer pode ser responsável por uma funcionalidade', async () => {
        const res = await as(projectManager).patch(`${base}/features/${featureId}/assignee`).send({ assigneeId: pmId });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('assigneeId');
        const ok = await as(projectManager).patch(`${base}/features/${featureId}/assignee`).send({ assigneeId: developerId });
        expect(ok.status).toBe(200);
    });

    it('o developer responsável muda o estado', async () => {
        const board = await as(developer).get(`${base}/board`);
        expect(board.body.features.find((f) => Number(f.id) === Number(featureId)).canMove).toBe(true);
        const res = await as(developer).patch(`${base}/features/${featureId}/status`).send({ status: 'in_progress' });
        expect(res.status).toBe(200);
        expect(res.body.statusLog[0].changedBy).toBe('Rui Matos');
    });

    it('o Product Manager, o Project Manager e developers de fora da equipa não mudam o estado', async () => {
        for (const token of [pm, projectManager, otherDeveloper]) {
            expect((await as(token).patch(`${base}/features/${featureId}/status`).send({ status: 'in_review' })).status).toBe(403);
            expect((await as(token).get(`${base}/features/${featureId}`)).body.canChangeStatus).toBe(false);
        }
    });
});
