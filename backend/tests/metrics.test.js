import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Lead time e cycle time', () => {
    let projectManager, developer, customer;
    const url = (productId) => `/api/products/${productId}/metrics`;
    const byTitle = (res, title) => res.body.features.find((f) => f.title === title);

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
    });

    it('o lead time vai do pedido à entrega e o cycle time do desenvolvimento à entrega', async () => {
        const res = await as(projectManager).get(url(1));
        expect(res.status).toBe(200);
        const search = byTitle(res, 'Pesquisa global');
        expect(search.leadDays).toBe(50);
        expect(search.cycleDays).toBe(18);
        const history = byTitle(res, 'Histórico de atividade do cliente');
        expect(history.leadDays).toBe(49);
        expect(history.cycleDays).toBe(15);
    });

    it('as médias usam só as funcionalidades entregues', async () => {
        const res = await as(projectManager).get(url(1));
        expect(res.body.avgLeadDays).toBe(50);
        expect(res.body.avgCycleDays).toBe(17);
    });

    it('uma funcionalidade em desenvolvimento não tem lead time e o cycle time conta até hoje', async () => {
        const res = await as(projectManager).get(url(1));
        const feature = byTitle(res, 'Exportação de relatórios para Excel');
        expect(feature.leadDays).toBeNull();
        expect(feature.deliveredAt).toBeNull();
        const elapsed = Math.round((Date.now() - new Date(feature.startedAt)) / (24 * 60 * 60 * 1000));
        expect(feature.cycleDays).toBe(Math.max(elapsed, 0));
    });

    it('um pedido sem desenvolvimento iniciado não tem cycle time', async () => {
        const res = await as(projectManager).get(url(1));
        const feature = byTitle(res, 'Relatório de comissões por vendedor');
        expect(feature.startedAt).toBeNull();
        expect(feature.cycleDays).toBeNull();
        expect(feature.leadDays).toBeNull();
    });

    it('um projeto sem entregas medidas não tem médias', async () => {
        const res = await as(projectManager).get(url(2));
        expect(res.status).toBe(200);
        expect(res.body.avgLeadDays).toBeNull();
        expect(res.body.avgCycleDays).toBeNull();
    });

    it('um developer também vê as métricas', async () => {
        const res = await as(developer).get(url(1));
        expect(res.status).toBe(200);
    });

    it('um cliente não vê as métricas e sem sessão dá 401', async () => {
        const client = await as(customer).get(url(1));
        expect(client.status).toBe(403);
        const anonymous = await api.get(url(1));
        expect(anonymous.status).toBe(401);
    });
});
