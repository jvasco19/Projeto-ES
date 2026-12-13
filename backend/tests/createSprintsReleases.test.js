import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users, dayFromToday } from './helpers.js';

describe('Criar, editar e apagar sprints e releases', () => {
    let pm, projectManager, developer, base, milestoneId;

    beforeAll(async () => {
        pm = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);

        const product = (await as(projectManager).post('/api/products').send({ name: 'Produto do planeamento' })).body;
        base = `/api/products/${product.id}`;
        await as(projectManager).post(`${base}/members`).send({ email: users.productManager, role: 'product_manager' });
        await as(projectManager).post(`${base}/members`).send({ email: users.developer, role: 'developer' });
        milestoneId = (await as(projectManager).post(`${base}/milestones`)
            .send({ name: 'Entrega ao cliente', dueDate: dayFromToday(60) })).body.id;
    });

    describe('sprints', () => {
        const sprint = (name, start, end) => ({
            name, goal: 'Primeiras funcionalidades', startDate: dayFromToday(start), endDate: dayFromToday(end), capacity: 30,
        });

        it('o Project Manager cria um sprint, que fica planeado', async () => {
            const res = await as(projectManager).post(`${base}/sprints`).send(sprint('Sprint 1', 1, 14));
            expect(res.status).toBe(201);
            expect(res.body.name).toBe('Sprint 1');
            expect(res.body.state).toBe('planned');
            expect(res.body.capacity).toBe(30);
            expect(res.body.committed).toBe(0);

            const list = await as(developer).get(`${base}/sprints`);
            expect(list.body.map((s) => s.name)).toEqual(['Sprint 1']);
        });

        it('não cria dois sprints com o mesmo nome', async () => {
            const res = await as(projectManager).post(`${base}/sprints`).send(sprint('Sprint 1', 30, 40));
            expect(res.status).toBe(409);
            expect(res.body.field).toBe('name');
        });

        it('um sprint não se sobrepõe a outro do mesmo produto', async () => {
            const res = await as(projectManager).post(`${base}/sprints`).send(sprint('Sprint 2', 10, 20));
            expect(res.status).toBe(409);
            expect(res.body.field).toBe('startDate');
        });

        it('valida as datas e a capacidade', async () => {
            const send = (body) => as(projectManager).post(`${base}/sprints`).send(body);
            expect((await send(sprint('Sprint X', -1, 5))).body.field).toBe('startDate');
            expect((await send(sprint('Sprint X', 20, 18))).body.field).toBe('endDate');
            expect((await send({ ...sprint('Sprint X', 20, 30), endDate: '2027-02-30' })).body.field).toBe('endDate');
            expect((await send({ ...sprint('Sprint X', 20, 30), capacity: 0 })).body.field).toBe('capacity');
            expect((await send({ ...sprint('', 20, 30) })).body.field).toBe('name');
        });

        it('só o Project Manager cria sprints', async () => {
            expect((await as(pm).post(`${base}/sprints`).send(sprint('Sprint 3', 50, 60))).status).toBe(403);
            expect((await as(developer).post(`${base}/sprints`).send(sprint('Sprint 3', 50, 60))).status).toBe(403);
        });

        describe('editar e apagar', () => {
            let first, second;
            const seed = {};

            beforeAll(async () => {
                const list = (await as(projectManager).get(`${base}/sprints`)).body;
                first = list.find((s) => s.name === 'Sprint 1');
                second = (await as(projectManager).post(`${base}/sprints`).send(sprint('Sprint 2', 30, 43))).body;
                (await as(projectManager).get('/api/products/1/sprints')).body.forEach((s) => { seed[s.state] = s; });
            });

            it('o Project Manager muda o nome, o objetivo, as datas e a capacidade', async () => {
                const res = await as(projectManager).patch(`${base}/sprints/${first.id}`)
                    .send({ name: 'Sprint 1A', goal: '', endDate: dayFromToday(20), capacity: 25 });
                expect(res.status).toBe(200);
                expect(res.body.name).toBe('Sprint 1A');
                expect(res.body.goal).toBeNull();
                expect(res.body.endDate).toBe(dayFromToday(20));
                expect(res.body.capacity).toBe(25);
                expect(res.body.startDate).toBe(first.startDate);
            });

            it('ao editar, as datas não podem coincidir com outro sprint nem começar no passado', async () => {
                const overlap = await as(projectManager).patch(`${base}/sprints/${first.id}`).send({ endDate: dayFromToday(35) });
                expect(overlap.status).toBe(409);
                const past = await as(projectManager).patch(`${base}/sprints/${first.id}`).send({ startDate: dayFromToday(-2) });
                expect(past.body.field).toBe('startDate');
            });

            it('um sprint a decorrer não muda a data de início e um terminado não muda nada', async () => {
                const active = await as(projectManager).patch(`/api/products/1/sprints/${seed.active.id}`).send({ startDate: dayFromToday(1) });
                expect(active.status).toBe(400);
                expect(active.body.field).toBe('startDate');
                const closed = await as(projectManager).patch(`/api/products/1/sprints/${seed.closed.id}`).send({ name: 'X' });
                expect(closed.status).toBe(409);
            });

            it('só se apaga um sprint que ainda não começou', async () => {
                expect((await as(projectManager).delete(`/api/products/1/sprints/${seed.active.id}`)).status).toBe(409);
                expect((await as(projectManager).delete(`/api/products/1/sprints/${seed.closed.id}`)).status).toBe(409);

                const res = await as(projectManager).delete(`${base}/sprints/${second.id}`);
                expect(res.status).toBe(204);
                const list = await as(projectManager).get(`${base}/sprints`);
                expect(list.body.map((s) => s.name)).toEqual(['Sprint 1A']);
            });

            it('iniciar um sprint antes da data passa o início para hoje', async () => {
                const res = await as(projectManager).post(`${base}/sprints/${first.id}/start`);
                expect(res.status).toBe(200);
                expect(res.body.state).toBe('active');
                expect(res.body.startDate).toBe(dayFromToday(0));
                expect(res.body.endDate).toBe(dayFromToday(20));

                const again = await as(projectManager).post(`${base}/sprints/${first.id}/start`);
                expect(again.status).toBe(409);
            });

            it('não se inicia um sprint enquanto outro está a decorrer', async () => {
                const planned = seed.planned;
                const res = await as(projectManager).post(`/api/products/1/sprints/${planned.id}/start`);
                expect(res.status).toBe(409);
                const after = await as(projectManager).get(`/api/products/1/sprints/${planned.id}`);
                expect(after.body.startDate).toBe(planned.startDate);
            });

            it('só o Project Manager inicia sprints', async () => {
                expect((await as(pm).post(`/api/products/1/sprints/${seed.planned.id}/start`)).status).toBe(403);
            });

            it('só o Project Manager edita e apaga sprints', async () => {
                expect((await as(pm).patch(`${base}/sprints/${first.id}`).send({ name: 'Y' })).status).toBe(403);
                expect((await as(developer).delete(`${base}/sprints/${first.id}`)).status).toBe(403);
            });
        });
    });

    describe('releases', () => {
        const release = (name, extra = {}) => ({
            name, objective: 'Primeira versão', startDate: dayFromToday(1), endDate: dayFromToday(45), ...extra,
        });

        it('o Project Manager cria uma release ligada a uma milestone', async () => {
            const res = await as(projectManager).post(`${base}/releases`).send(release('v1.0', { milestoneId }));
            expect(res.status).toBe(201);
            expect(res.body.status).toBe('planned');
            expect(res.body.milestoneName).toBe('Entrega ao cliente');
            expect(res.body.features).toEqual([]);

            const list = await as(developer).get(`${base}/releases`);
            expect(list.body.map((r) => r.name)).toEqual(['v1.0']);
        });

        it('a milestone é opcional', async () => {
            const res = await as(projectManager).post(`${base}/releases`).send(release('v1.1'));
            expect(res.status).toBe(201);
            expect(res.body.milestoneId).toBeNull();
        });

        it('não cria duas releases com o mesmo nome', async () => {
            const res = await as(projectManager).post(`${base}/releases`).send(release('v1.0'));
            expect(res.status).toBe(409);
            expect(res.body.field).toBe('name');
        });

        it('valida as datas e a milestone', async () => {
            const send = (body) => as(projectManager).post(`${base}/releases`).send(body);
            expect((await send(release('v2', { endDate: dayFromToday(0), startDate: dayFromToday(5) }))).body.field).toBe('endDate');
            expect((await send(release('v2', { startDate: 'amanhã' }))).body.field).toBe('startDate');
            expect((await send(release('v2', { milestoneId: 1 }))).body.field).toBe('milestoneId');
            expect((await send(release(''))).body.field).toBe('name');
        });

        it('só o Project Manager cria releases', async () => {
            expect((await as(pm).post(`${base}/releases`).send(release('v3'))).status).toBe(403);
            expect((await as(developer).post(`${base}/releases`).send(release('v3'))).status).toBe(403);
        });

        describe('editar e apagar', () => {
            let v10, v11;

            beforeAll(async () => {
                const list = (await as(projectManager).get(`${base}/releases`)).body;
                v10 = list.find((r) => r.name === 'v1.0');
                v11 = list.find((r) => r.name === 'v1.1');
            });

            it('o Project Manager muda os dados, o estado e tira a milestone', async () => {
                const res = await as(projectManager).patch(`${base}/releases/${v10.id}`)
                    .send({ name: 'v1.0.1', objective: 'Correções', status: 'in_progress', milestoneId: null });
                expect(res.status).toBe(200);
                expect(res.body.name).toBe('v1.0.1');
                expect(res.body.objective).toBe('Correções');
                expect(res.body.status).toBe('in_progress');
                expect(res.body.milestoneId).toBeNull();
                expect(res.body.startDate).toBe(v10.startDate);
            });

            it('valida o estado, as datas e o nome repetido', async () => {
                const edit = (body) => as(projectManager).patch(`${base}/releases/${v10.id}`).send(body);
                expect((await edit({ status: 'cancelled' })).body.field).toBe('status');
                expect((await edit({ endDate: dayFromToday(-30) })).body.field).toBe('endDate');
                expect((await edit({ name: 'v1.1' })).status).toBe(409);
            });

            it('apagar uma release deixa as funcionalidades por planear', async () => {
                const feature = (await as(pm).post(`${base}/features`).send({ title: 'Exportar CSV', description: 'x' })).body;
                await as(projectManager).post(`${base}/releases/${v11.id}/features`).send({ featureId: feature.id });

                const res = await as(projectManager).delete(`${base}/releases/${v11.id}`);
                expect(res.status).toBe(204);
                expect((await as(projectManager).get(`${base}/releases/${v11.id}`)).status).toBe(404);
                const other = await as(projectManager).get(`${base}/releases/${v10.id}`);
                const candidate = other.body.candidates.find((f) => Number(f.id) === Number(feature.id));
                expect(candidate.releaseId).toBeNull();
            });

            it('uma release lançada não pode ser apagada', async () => {
                const done = (await as(projectManager).get('/api/products/1/releases')).body.find((r) => r.status === 'done');
                expect((await as(projectManager).delete(`/api/products/1/releases/${done.id}`)).status).toBe(409);
            });

            it('só o Project Manager edita e apaga releases', async () => {
                expect((await as(pm).patch(`${base}/releases/${v10.id}`).send({ name: 'Z' })).status).toBe(403);
                expect((await as(developer).delete(`${base}/releases/${v10.id}`)).status).toBe(403);
            });
        });
    });
});
