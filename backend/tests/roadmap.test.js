import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Representação visual do roadmap', () => {
    let productManager, developer, growthDeveloper;
    const releasesUrl = '/api/products/1/releases';
    const release = (list, name) => list.find((r) => r.name === name);
    const feature = (list, title) => list.flatMap((r) => r.features).find((f) => f.title === title);
    const roadmap = async () => (await as(productManager).get(releasesUrl)).body;

    beforeAll(async () => {
        productManager = await login(users.productManager);
        developer = await login(users.developer);
        growthDeveloper = await login(users.otherTeamDeveloper);
    });

    describe('Evolução prevista', () => {
        it('o Product Manager vê as releases pela ordem das datas, com o objetivo e a milestone', async () => {
            const res = await as(productManager).get(releasesUrl);
            expect(res.status).toBe(200);
            expect(res.body.map((r) => [r.name, r.startDate, r.endDate, r.objective, r.milestoneName])).toEqual([
                ['v2.5', '2026-08-20', '2026-09-30', 'Melhorar a importação de dados', null],
                ['v3.0', '2026-10-01', '2026-12-15', 'Relatórios e exportações para clientes empresariais', 'Lançamento B2B'],
                ['v3.1', '2027-01-04', '2027-02-28', 'Faturação e previsão de vendas', 'Integrações bancárias'],
                ['v3.2', '2027-03-01', '2027-04-30', 'Mobilidade e assistência inteligente', null],
            ]);
        });

        it('cada release mostra as suas funcionalidades com as datas previstas', async () => {
            const releases = await roadmap();
            expect(release(releases, 'v3.0').features.map((f) => [f.title, f.startDate, f.endDate])).toEqual([
                ['API de exportação de dados', '2026-10-01', '2026-11-10'],
                ['Notificações por email', '2026-10-05', '2026-11-20'],
                ['Exportação de relatórios para Excel', '2026-10-12', '2026-11-28'],
            ]);
            expect(release(releases, 'v3.2').features.map((f) => f.title)).toEqual(['Aplicação móvel offline', 'Assistente de email com IA']);
        });
    });

    describe('Situação atual', () => {
        it('mostra o estado de cada funcionalidade', async () => {
            const releases = await roadmap();
            expect(release(releases, 'v3.0').features.map((f) => f.status)).toEqual(['in_progress', 'in_review', 'in_progress']);
            expect(release(releases, 'v2.5').features.map((f) => f.status)).toEqual(['done', 'done']);
        });

        it('as funcionalidades por concluir com a data de fim já passada aparecem atrasadas', async () => {
            const releases = await roadmap();
            expect(release(releases, 'v3.0').features.map((f) => f.late)).toEqual([true, true, true]);
        });

        it('as funcionalidades concluídas e as que ainda estão dentro do prazo não aparecem atrasadas', async () => {
            const releases = await roadmap();
            for (const name of ['v2.5', 'v3.1', 'v3.2']) {
                expect(release(releases, name).features.map((f) => f.late)).not.toContain(true);
            }
        });

        it('uma funcionalidade atrasada deixa de estar atrasada quando é concluída', async () => {
            const notifications = feature(await roadmap(), 'Notificações por email');
            const statusUrl = `/api/products/1/features/${notifications.id}/status`;
            expect(notifications.late).toBe(true);

            const done = await as(growthDeveloper).patch(statusUrl).send({ status: 'done' });
            expect(done.status).toBe(200);
            try {
                expect(feature(await roadmap(), 'Notificações por email').late).toBe(false);
            } finally {
                // volta ao estado do seed para não mexer nos outros testes
                await as(growthDeveloper).patch(statusUrl).send({ status: 'in_review' });
            }
        });
    });

    describe('Roadmap vazio', () => {
        it('um produto sem releases planeadas devolve o roadmap vazio', async () => {
            const created = await as(developer).post('/api/products').send({ name: 'Produto sem roadmap' });
            const res = await as(developer).get(`/api/products/${created.body.id}/releases`);
            expect(res.status).toBe(200);
            expect(res.body).toEqual([]);
        });
    });
});

describe('Roadmap para clientes', () => {
    let lumenCustomer, atlasCustomer, projectManager, developer;
    const lumenDocs = '/api/products/4/roadmap';
    const fieldnote = '/api/products/5/roadmap';
    const atlas = '/api/products/1/roadmap';
    const titles = (items) => items.map((i) => i.title).sort();
    const allItems = (roadmap) => [...roadmap.shortTerm, ...roadmap.mediumTerm, ...roadmap.longTerm, ...roadmap.done];

    beforeAll(async () => {
        lumenCustomer = await login(users.productManager);
        atlasCustomer = await login(users.customer);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
    });

    describe('Prazos', () => {
        it('o cliente vê o que está planeado a curto, médio e longo prazo e o que já foi concluído', async () => {
            const res = await as(lumenCustomer).get(lumenDocs);
            expect(res.status).toBe(200);
            expect(titles(res.body.shortTerm)).toEqual(['Comentários na margem do documento', 'Exportar documentos para PDF com índice automático']);
            expect(titles(res.body.mediumTerm)).toEqual(['Histórico de versões do documento']);
            expect(titles(res.body.longTerm)).toEqual(['Assinatura digital de documentos']);
            expect(titles(res.body.done)).toEqual(['Integração com Google Drive', 'Índice automático']);
        });

        it('uma funcionalidade concluída numa release ainda por lançar fica no prazo da release', async () => {
            const res = await as(lumenCustomer).get(lumenDocs);
            expect(titles(res.body.shortTerm)).toContain('Comentários na margem do documento');
            expect(titles(res.body.done)).not.toContain('Comentários na margem do documento');
        });

        it('as funcionalidades sem release não aparecem no roadmap', async () => {
            const res = await as(lumenCustomer).get(lumenDocs);
            expect(titles(allItems(res.body))).not.toContain('Modelos de documentos');
        });

        it('cada item mostra a release e não mostra story points nem equipas', async () => {
            const res = await as(atlasCustomer).get(atlas);
            const items = allItems(res.body);
            expect(items.length).toBe(9);
            for (const item of items) {
                expect(Object.keys(item).sort()).toEqual(['id', 'releaseName', 'title']);
            }
            expect(res.body.done.map((i) => i.releaseName)).toEqual(['v2.5', 'v2.5']);
        });
    });

    describe('Roadmap vazio', () => {
        it('um produto sem releases devolve as quatro listas vazias', async () => {
            const res = await as(lumenCustomer).get(fieldnote);
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ shortTerm: [], mediumTerm: [], longTerm: [], done: [] });
        });
    });

    describe('Acesso', () => {
        it('a equipa do produto não usa o roadmap para clientes', async () => {
            const pm = await as(projectManager).get(atlas);
            expect(pm.status).toBe(403);
            const dev = await as(developer).get(atlas);
            expect(dev.status).toBe(403);
        });

        it('um cliente não vê o roadmap de um produto que não acompanha', async () => {
            const res = await as(atlasCustomer).get(lumenDocs);
            expect(res.status).toBe(404);
        });

        it('sem sessão não vê o roadmap', async () => {
            const res = await api.get(atlas);
            expect(res.status).toBe(401);
        });
    });
});
