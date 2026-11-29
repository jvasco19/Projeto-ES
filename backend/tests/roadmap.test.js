import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('Representação visual do roadmap', () => {
    let productManager, developer;
    const releasesUrl = '/api/products/1/releases';
    const date = /^\d{4}-\d{2}-\d{2}$/;

    beforeAll(async () => {
        productManager = await login(users.productManager);
        developer = await login(users.developer);
    });

    it('o Product Manager vê as funcionalidades de cada release com as datas e o estado atual', async () => {
        const res = await as(productManager).get(releasesUrl);
        expect(res.status).toBe(200);

        const features = res.body.flatMap((r) => r.features);
        expect(features.length).toBeGreaterThan(0);
        for (const f of features) {
            expect(['todo', 'in_progress', 'in_review', 'done']).toContain(f.status);
            expect(f.startDate).toMatch(date);
            expect(f.endDate).toMatch(date);
            expect(f.endDate >= f.startDate).toBe(true);
        }
    });

    it('cada release aparece com o seu objetivo e as datas', async () => {
        const res = await as(productManager).get(releasesUrl);
        const v30 = res.body.find((r) => r.name === 'v3.0');
        expect(v30.objective).toBe('Relatórios e exportações para clientes empresariais');
        for (const r of res.body) {
            expect(r.objective).toBeTruthy();
            expect(r.startDate).toMatch(date);
            expect(r.endDate).toMatch(date);
        }
    });

    it('um produto sem releases devolve o roadmap vazio', async () => {
        const created = await as(developer).post('/api/products').send({ name: 'Produto sem roadmap' });
        const res = await as(developer).get(`/api/products/${created.body.id}/releases`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });
});
