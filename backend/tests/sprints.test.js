import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Planeamento do sprint', () => {
    let pm, projectManager, developer, customer;
    const sprints = {};
    const sprintsUrl = '/api/products/1/sprints';
    const sprint = (name) => `${sprintsUrl}/${sprints[name]}`;
    const ids = (list) => list.map((f) => Number(f.id));

    beforeAll(async () => {
        pm = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
        const res = await as(pm).get(sprintsUrl);
        res.body.forEach((s) => { sprints[s.name] = s.id; });
    });

    describe('Sprints do produto', () => {
        it('lista os sprints com o estado calculado pelas datas e os pontos comprometidos', async () => {
            const res = await as(pm).get(sprintsUrl);
            expect(res.status).toBe(200);
            expect(res.body.map((s) => s.name)).toEqual(['Sprint 13', 'Sprint 14', 'Sprint 15']);
            expect(res.body.map((s) => s.state)).toEqual(['closed', 'active', 'planned']);
            expect(res.body.map((s) => s.committed)).toEqual([15, 39, 21]);
            expect(res.body[2].capacity).toBe(40);
            expect(res.body[2].startDate.split('-').map((p) => p.length)).toEqual([4, 2, 2]);
        });

        it('um developer também vê os sprints', async () => {
            const res = await as(developer).get(sprintsUrl);
            expect(res.status).toBe(200);
        });

        it('um cliente não vê os sprints', async () => {
            const res = await as(customer).get(sprintsUrl);
            expect(res.status).toBe(403);
        });

        it('sem sessão não vê os sprints', async () => {
            const res = await api.get(sprintsUrl);
            expect(res.status).toBe(401);
        });
    });

    describe('Sprint Backlog', () => {
        it('mostra as funcionalidades do sprint e os pontos face à capacidade', async () => {
            const res = await as(pm).get(sprint('Sprint 15'));
            expect(res.status).toBe(200);
            expect(res.body.features.map((f) => f.title)).toEqual(['Faturação recorrente']);
            expect(res.body.committed).toBe(21);
            expect(res.body.capacity).toBe(40);
        });

        it('os candidatos não incluem funcionalidades concluídas nem as que já estão neste sprint', async () => {
            const res = await as(pm).get(sprint('Sprint 15'));
            const candidates = res.body.candidates;
            expect(candidates.every((c) => c.status !== 'done')).toBe(true);
            expect(ids(candidates)).not.toContain(5);
            expect(candidates.find((c) => Number(c.id) === 3).sprintName).toBe('Sprint 14');
            expect(candidates.find((c) => Number(c.id) === 6).sprintName).toBeNull();
        });

        it('um sprint que não existe dá 404 e um id inválido dá 400', async () => {
            const missing = await as(pm).get(`${sprintsUrl}/9999`);
            expect(missing.status).toBe(404);
            const invalid = await as(pm).get(`${sprintsUrl}/abc`);
            expect(invalid.status).toBe(400);
            expect(invalid.body.field).toBe('sprintId');
        });
    });

    describe('Associar ao sprint', () => {
        it('associa a funcionalidade e ela passa a fazer parte do Sprint Backlog', async () => {
            const res = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 6 });
            expect(res.status).toBe(200);
            expect(ids(res.body.features)).toContain(6);
            expect(ids(res.body.candidates)).not.toContain(6);
            expect(res.body.committed).toBe(24);
        });

        it('se a funcionalidade já está noutro sprint mostra um erro e a associação não é feita', async () => {
            const res = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 3 });
            expect(res.status).toBe(409);
            expect(res.body.field).toBe('featureId');
            expect(res.body.error).toContain('Sprint 14');
            const planned = await as(pm).get(sprint('Sprint 15'));
            expect(ids(planned.body.features)).not.toContain(3);
            const active = await as(pm).get(sprint('Sprint 14'));
            expect(ids(active.body.features)).toContain(3);
        });

        it('não associa duas vezes a mesma funcionalidade ao mesmo sprint', async () => {
            const res = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 6 });
            expect(res.status).toBe(409);
        });

        it('se a capacidade for ultrapassada avisa que o sprint fica sobrecarregado e pede confirmação antes de guardar', async () => {
            const res = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 13 });
            expect(res.status).toBe(409);
            expect(res.body.field).toBe('confirm');
            expect(res.body.error).toContain('58 de 40');
            const after = await as(pm).get(sprint('Sprint 15'));
            expect(ids(after.body.features)).not.toContain(13);
            expect(after.body.committed).toBe(24);
        });

        it('com a confirmação guarda mesmo acima da capacidade', async () => {
            const res = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 13, confirm: true });
            expect(res.status).toBe(200);
            expect(ids(res.body.features)).toContain(13);
            expect(res.body.committed).toBe(58);
        });

        it('não associa funcionalidades concluídas', async () => {
            const res = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 11 });
            expect(res.status).toBe(400);
            expect(res.body.field).toBe('featureId');
        });

        it('associa e retira funcionalidades de um sprint ativo, mas não de um que já terminou', async () => {
            const added = await as(pm).post(`${sprint('Sprint 14')}/features`).send({ featureId: 10, confirm: true });
            expect(added.status).toBe(200);
            expect(ids(added.body.features)).toContain(10);
            const removed = await as(pm).delete(`${sprint('Sprint 14')}/features/10`);
            expect(removed.status).toBe(200);
            const closed = await as(pm).post(`${sprint('Sprint 13')}/features`).send({ featureId: 10 });
            expect(closed.status).toBe(409);
            expect(closed.body.error).toBe('O Sprint 13 já terminou.');
        });

        it('uma funcionalidade que não existe dá 404 e sem funcionalidade dá 400', async () => {
            const missing = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 9999 });
            expect(missing.status).toBe(404);
            const empty = await as(pm).post(`${sprint('Sprint 15')}/features`).send({});
            expect(empty.status).toBe(400);
            expect(empty.body.field).toBe('featureId');
        });

        it('só o Product Manager associa funcionalidades ao sprint', async () => {
            const dev = await as(developer).post(`${sprint('Sprint 15')}/features`).send({ featureId: 10 });
            expect(dev.status).toBe(403);
            const scrum = await as(projectManager).post(`${sprint('Sprint 15')}/features`).send({ featureId: 10 });
            expect(scrum.status).toBe(403);
        });
    });

    describe('Retirar do sprint', () => {
        it('retira a funcionalidade e ela volta ao Product Backlog', async () => {
            const res = await as(pm).delete(`${sprint('Sprint 15')}/features/13`);
            expect(res.status).toBe(200);
            expect(ids(res.body.features)).not.toContain(13);
            expect(res.body.committed).toBe(24);
            expect(res.body.candidates.find((c) => Number(c.id) === 13).sprintName).toBeNull();
        });

        it('não retira uma funcionalidade que não está no sprint', async () => {
            const res = await as(pm).delete(`${sprint('Sprint 15')}/features/13`);
            expect(res.status).toBe(404);
        });

        it('um developer não retira funcionalidades do sprint', async () => {
            const res = await as(developer).delete(`${sprint('Sprint 15')}/features/6`);
            expect(res.status).toBe(403);
        });
    });

    describe('Sprint que já terminou', () => {
        it('uma funcionalidade por acabar pode passar para o sprint seguinte', async () => {
            const res = await as(pm).post(`${sprint('Sprint 15')}/features`).send({ featureId: 7 });
            expect(res.status).toBe(200);
            expect(ids(res.body.features)).toContain(7);
            const closed = await as(pm).get(sprint('Sprint 13'));
            expect(ids(closed.body.features)).not.toContain(7);
        });

        it('não se retiram funcionalidades de um sprint que já terminou', async () => {
            const res = await as(pm).delete(`${sprint('Sprint 13')}/features/1`);
            expect(res.status).toBe(409);
            expect(res.body.error).toBe('O Sprint 13 já terminou.');
        });
    });
});