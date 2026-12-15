import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users, dayFromToday } from './helpers.js';

describe('Funcionalidades por estimar no sprint', () => {
    let pm, projectManager, developer, base, teamId, sprintId;

    async function newFeatureInSprint(title) {
        const id = (await as(pm).post(`${base}/features`).send({ title, description: 'x' })).body.id;
        await as(projectManager).patch(`${base}/features/${id}/team`).send({ teamId });
        const res = await as(pm).post(`${base}/sprints/${sprintId}/features`).send({ featureId: id });
        return { id, res };
    }

    beforeAll(async () => {
        pm = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);

        const product = (await as(projectManager).post('/api/products').send({ name: 'Produto das estimativas' })).body;
        base = `/api/products/${product.id}`;
        await as(projectManager).post(`${base}/members`).send({ email: users.productManager, role: 'product_manager' });
        teamId = (await as(projectManager).post(`${base}/teams`).send({ name: 'Core', capacity: 30 })).body.id;
        await as(projectManager).post(`${base}/members`).send({ email: users.developer, role: 'developer', teamId });
        sprintId = (await as(projectManager).post(`${base}/sprints`).send({
            name: 'Sprint 1', goal: 'Estimar no planeamento', startDate: dayFromToday(1), endDate: dayFromToday(14), capacity: 30,
        })).body.id;
    });

    it('uma funcionalidade sem story points pode entrar no sprint e não conta para a capacidade', async () => {
        const { id, res } = await newFeatureInSprint('Exportar CSV');
        expect(res.status).toBe(200);
        expect(res.body.features.map((f) => Number(f.id))).toContain(Number(id));
        expect(res.body.committed).toBe(0);
    });

    it('sem story points não sai de Por fazer', async () => {
        const { id } = await newFeatureInSprint('Importar CSV');
        const detail = await as(developer).get(`${base}/features/${id}`);
        expect(detail.body.allowedStatuses).toEqual([]);

        const res = await as(developer).patch(`${base}/features/${id}/status`).send({ status: 'in_progress' });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('status');
    });

    it('depois de o developer estimar já pode começar', async () => {
        const { id } = await newFeatureInSprint('Pré-visualizar CSV');
        await as(developer).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 5 });

        const detail = await as(developer).get(`${base}/features/${id}`);
        expect(detail.body.allowedStatuses).toEqual(['in_progress']);

        const res = await as(developer).patch(`${base}/features/${id}/status`).send({ status: 'in_progress' });
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('in_progress');
    });
});
