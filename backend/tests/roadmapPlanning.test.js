import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users, dayFromToday } from './helpers.js';

describe('Planear no roadmap', () => {
    let projectManager, pm, developer, customer;
    let base, teamId, milestoneId, release, otherRelease, sprint;

    async function newFeature(title, storyPoints = 3) {
        const id = (await as(pm).post(`${base}/features`).send({ title, description: 'x' })).body.id;
        await as(developer).patch(`${base}/features/${id}/estimate`).send({ storyPoints });
        return id;
    }

    const addToRelease = (releaseId, featureId) =>
        as(projectManager).post(`${base}/releases/${releaseId}/features`).send({ featureId });
    const changeDates = (releaseId, featureId, body, who = projectManager) =>
        as(who).patch(`${base}/releases/${releaseId}/features/${featureId}`).send(body);
    const datesIn = (detail, featureId) => {
        const feature = detail.features.find((f) => Number(f.id) === Number(featureId));
        return [feature.startDate, feature.endDate];
    };

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        pm = await login(users.productManager);
        developer = await login(users.developer);
        customer = await login(users.otherCustomer);

        const product = (await as(projectManager).post('/api/products').send({ name: 'Produto do roadmap' })).body;
        base = `/api/products/${product.id}`;
        await as(projectManager).post(`${base}/members`).send({ email: users.productManager, role: 'product_manager' });
        teamId = (await as(projectManager).post(`${base}/teams`).send({ name: 'Core', capacity: 40 })).body.id;
        await as(projectManager).post(`${base}/members`).send({ email: users.developer, role: 'developer', teamId });
        await as(customer).post(`/api/links/${product.linkToken}/follow`);

        milestoneId = (await as(projectManager).post(`${base}/milestones`)
            .send({ name: 'Entrega', dueDate: dayFromToday(90) })).body.id;
        release = (await as(projectManager).post(`${base}/releases`)
            .send({ name: 'v1', startDate: dayFromToday(10), endDate: dayFromToday(60), milestoneId })).body;
        otherRelease = (await as(projectManager).post(`${base}/releases`)
            .send({ name: 'v2', startDate: dayFromToday(70), endDate: dayFromToday(120) })).body;
        sprint = (await as(projectManager).post(`${base}/sprints`)
            .send({ name: 'Sprint 1', startDate: dayFromToday(5), endDate: dayFromToday(18), capacity: 40 })).body;
    });

    describe('datas ao entrar numa release', () => {
        it('sem sprint, a funcionalidade fica com as datas da release', async () => {
            const id = await newFeature('Sem sprint');
            const res = await addToRelease(release.id, id);
            expect(res.status).toBe(200);
            expect(datesIn(res.body, id)).toEqual([release.startDate, release.endDate]);
        });

        it('num sprint, a funcionalidade fica com as datas do sprint', async () => {
            const id = await newFeature('No sprint');
            await as(pm).post(`${base}/sprints/${sprint.id}/features`).send({ featureId: id });
            const res = await addToRelease(release.id, id);
            expect(datesIn(res.body, id)).toEqual([sprint.startDate, sprint.endDate]);
        });

        it('ao mudar de release, fica com as datas da nova release', async () => {
            const id = await newFeature('Muda de release');
            await addToRelease(release.id, id);
            await as(projectManager).delete(`${base}/releases/${release.id}/features/${id}`);
            const res = await addToRelease(otherRelease.id, id);
            expect(datesIn(res.body, id)).toEqual([otherRelease.startDate, otherRelease.endDate]);
        });
    });

    describe('mudar as datas de uma funcionalidade', () => {
        let id;

        beforeAll(async () => {
            id = await newFeature('Datas próprias');
            await addToRelease(release.id, id);
        });

        it('o Project Manager muda as datas, que podem ficar fora da release', async () => {
            const res = await changeDates(release.id, id, { startDate: dayFromToday(50), endDate: dayFromToday(75) });
            expect(res.status).toBe(200);
            expect(datesIn(res.body, id)).toEqual([dayFromToday(50), dayFromToday(75)]);
        });

        it('mudar as datas da release não mexe nas da funcionalidade', async () => {
            await as(projectManager).patch(`${base}/releases/${release.id}`)
                .send({ startDate: dayFromToday(12), endDate: dayFromToday(62) });
            const detail = (await as(projectManager).get(`${base}/releases/${release.id}`)).body;
            expect(datesIn(detail, id)).toEqual([dayFromToday(50), dayFromToday(75)]);
        });

        it('valida as datas', async () => {
            const backwards = await changeDates(release.id, id, { startDate: dayFromToday(30), endDate: dayFromToday(20) });
            expect(backwards.status).toBe(400);
            expect(backwards.body.error).toBe('A funcionalidade tem de terminar depois de começar');
            expect((await changeDates(release.id, id, { startDate: 'amanhã', endDate: dayFromToday(20) })).body.field).toBe('startDate');
            expect((await changeDates(release.id, id, { startDate: dayFromToday(20) })).body.field).toBe('endDate');
        });

        it('a funcionalidade tem de estar nessa release', async () => {
            const res = await changeDates(otherRelease.id, id, { startDate: dayFromToday(80), endDate: dayFromToday(90) });
            expect(res.status).toBe(404);
        });

        it('só o Project Manager muda as datas', async () => {
            const body = { startDate: dayFromToday(20), endDate: dayFromToday(30) };
            expect((await changeDates(release.id, id, body, pm)).status).toBe(403);
            expect((await changeDates(release.id, id, body, developer)).status).toBe(403);
        });

        it('numa release lançada as datas já não mudam', async () => {
            const done = (await as(projectManager).post(`${base}/releases`)
                .send({ name: 'v0', startDate: dayFromToday(1), endDate: dayFromToday(3) })).body;
            const feature = await newFeature('Já lançada');
            await addToRelease(done.id, feature);
            await as(projectManager).patch(`${base}/releases/${done.id}`).send({ status: 'done' });
            const res = await changeDates(done.id, feature, { startDate: dayFromToday(1), endDate: dayFromToday(2) });
            expect(res.status).toBe(409);
        });
    });

    describe('funcionalidades arquivadas', () => {
        it('uma funcionalidade concluída e arquivada não conta no roadmap nem na milestone', async () => {
            const kept = await newFeature('Continua', 3);
            const archived = await newFeature('Arquivada', 5);
            await addToRelease(release.id, kept);
            await addToRelease(release.id, archived);
            await as(projectManager).patch(`${base}/features/${archived}/team`).send({ teamId });
            for (const status of ['in_progress', 'in_review', 'done']) {
                expect((await as(developer).patch(`${base}/features/${archived}/status`).send({ status })).status).toBe(200);
            }
            expect((await as(pm).post(`${base}/features/${archived}/archive`)).status).toBe(204);

            const releases = (await as(projectManager).get(`${base}/releases`)).body;
            const ids = releases.flatMap((r) => r.features.map((f) => Number(f.id)));
            expect(ids).toContain(Number(kept));
            expect(ids).not.toContain(Number(archived));

            const roadmap = (await as(customer).get(`${base}/roadmap`)).body;
            const titles = [...roadmap.shortTerm, ...roadmap.mediumTerm, ...roadmap.longTerm, ...roadmap.done].map((i) => i.title);
            expect(titles).toContain('Continua');
            expect(titles).not.toContain('Arquivada');

            const milestone = (await as(projectManager).get(`${base}/milestones`)).body.find((m) => Number(m.id) === Number(milestoneId));
            expect(milestone.progress).toBe(0);
        });
    });
});
