import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Planeamento de releases', () => {
    let projectManager, productManager, developer, customer;
    const releases = {};
    const releasesUrl = '/api/products/1/releases';
    const release = (name) => `${releasesUrl}/${releases[name]}`;
    const ids = (list) => list.map((f) => Number(f.id));

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        productManager = await login(users.productManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
        const res = await as(projectManager).get(releasesUrl);
        res.body.forEach((r) => { releases[r.name] = r.id; });
    });

    describe('Releases do produto', () => {
        it('lista as releases com o estado, as funcionalidades e as entregues', async () => {
            const res = await as(projectManager).get(releasesUrl);
            expect(res.status).toBe(200);
            expect(res.body.map((r) => r.name)).toEqual(['v2.5', 'v3.0', 'v3.1', 'v3.2']);
            expect(res.body.map((r) => r.status)).toEqual(['done', 'in_progress', 'planned', 'planned']);
            expect(res.body[1].featureCount).toBe(3);
            expect(res.body[1].features.length).toBe(3);
            expect(res.body[1].milestoneName).toBe('Lançamento B2B');
        });

        it('mostra quantas funcionalidades foram entregues em cada release lançada', async () => {
            const res = await as(projectManager).get(releasesUrl);
            const history = res.body.filter((r) => r.status === 'done').map((r) => [r.name, r.deliveredCount]);
            expect(history).toEqual([['v2.5', 2]]);
        });

        it('um developer também vê as releases', async () => {
            const res = await as(developer).get(releasesUrl);
            expect(res.status).toBe(200);
        });

        it('um cliente não vê as releases', async () => {
            const res = await as(customer).get(releasesUrl);
            expect(res.status).toBe(403);
        });

        it('sem sessão não vê as releases', async () => {
            const res = await api.get(releasesUrl);
            expect(res.status).toBe(401);
        });
    });

    describe('Detalhe da release', () => {
        it('mostra as funcionalidades da release e os candidatos com a release onde já estão', async () => {
            const res = await as(projectManager).get(release('v3.1'));
            expect(res.status).toBe(200);
            expect(res.body.features.map((f) => f.title).sort()).toEqual(['Faturação recorrente', 'Painel de previsão de vendas']);
            expect(ids(res.body.candidates)).not.toContain(5);
            expect(res.body.candidates.find((c) => Number(c.id) === 3).releaseName).toBe('v3.0');
            expect(res.body.candidates.find((c) => Number(c.id) === 10).releaseName).toBeNull();
        });

        it('uma release que não existe dá 404 e um id inválido dá 400', async () => {
            const missing = await as(projectManager).get(`${releasesUrl}/9999`);
            expect(missing.status).toBe(404);
            const invalid = await as(projectManager).get(`${releasesUrl}/abc`);
            expect(invalid.status).toBe(400);
            expect(invalid.body.field).toBe('releaseId');
        });
    });

    describe('Associar a uma release', () => {
        it('associa a funcionalidade e ela passa a fazer parte da release', async () => {
            const res = await as(projectManager).post(`${release('v3.1')}/features`).send({ featureId: 10 });
            expect(res.status).toBe(200);
            expect(ids(res.body.features)).toContain(10);
            expect(res.body.featureCount).toBe(3);
            expect(res.body.features.find((f) => Number(f.id) === 10).startDate).toBe(res.body.startDate);
        });

        it('se a funcionalidade já está noutra release mostra um erro com essa release e a associação não é feita', async () => {
            const res = await as(projectManager).post(`${release('v3.1')}/features`).send({ featureId: 3 });
            expect(res.status).toBe(409);
            expect(res.body.field).toBe('featureId');
            expect(res.body.error).toContain('v3.0');
            const planned = await as(projectManager).get(release('v3.1'));
            expect(ids(planned.body.features)).not.toContain(3);
            const current = await as(projectManager).get(release('v3.0'));
            expect(ids(current.body.features)).toContain(3);
        });

        it('não associa duas vezes a mesma funcionalidade à mesma release', async () => {
            const res = await as(projectManager).post(`${release('v3.1')}/features`).send({ featureId: 10 });
            expect(res.status).toBe(409);
        });

        it('não muda as funcionalidades de uma release já lançada', async () => {
            const res = await as(projectManager).post(`${release('v2.5')}/features`).send({ featureId: 6 });
            expect(res.status).toBe(409);
        });

        it('uma funcionalidade que não existe dá 404 e sem funcionalidade dá 400', async () => {
            const missing = await as(projectManager).post(`${release('v3.1')}/features`).send({ featureId: 9999 });
            expect(missing.status).toBe(404);
            const empty = await as(projectManager).post(`${release('v3.1')}/features`).send({});
            expect(empty.status).toBe(400);
            expect(empty.body.field).toBe('featureId');
        });

        it('só o Project Manager associa funcionalidades a releases', async () => {
            const pm = await as(productManager).post(`${release('v3.1')}/features`).send({ featureId: 6 });
            expect(pm.status).toBe(403);
            const dev = await as(developer).post(`${release('v3.1')}/features`).send({ featureId: 6 });
            expect(dev.status).toBe(403);
        });
    });

    describe('Retirar de uma release', () => {
        it('retira a funcionalidade e ela fica sem release', async () => {
            const res = await as(projectManager).delete(`${release('v3.1')}/features/10`);
            expect(res.status).toBe(200);
            expect(ids(res.body.features)).not.toContain(10);
            expect(res.body.candidates.find((c) => Number(c.id) === 10).releaseName).toBeNull();
        });

        it('não retira uma funcionalidade que não está na release', async () => {
            const res = await as(projectManager).delete(`${release('v3.1')}/features/10`);
            expect(res.status).toBe(404);
        });

        it('não retira funcionalidades de uma release já lançada', async () => {
            const res = await as(projectManager).delete(`${release('v2.5')}/features/11`);
            expect(res.status).toBe(409);
        });

        it('um Product Manager não retira funcionalidades de uma release', async () => {
            const res = await as(productManager).delete(`${release('v3.1')}/features/5`);
            expect(res.status).toBe(403);
        });
    });
});