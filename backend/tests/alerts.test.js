import { describe, it, expect, beforeAll } from 'vitest';
import { as, dayFromToday, login, users } from './helpers.js';

describe('Alertas de risco e de pedidos parados', () => {
    let projectManager, productManager, developer, customer, lumenProductManager, orbitProjectManager;
    const milestone = (list, name) => list.find((m) => m.name === name);
    const alerts = async (token, type) => (await as(token).get('/api/me/notifications')).body.filter((n) => n.type === type);

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        productManager = await login(users.productManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
        lumenProductManager = await login('joana.pires@exemplo.pt');
        orbitProjectManager = await login(users.otherTeamDeveloper);
    });

    describe('Risco das milestones', () => {
        it('uma milestone fica em risco quando o ritmo dos sprints não chega para os pontos que faltam', async () => {
            const res = await as(lumenProductManager).get('/api/products/4/milestones');
            expect(res.status).toBe(200);
            const pdf = milestone(res.body, 'Exportação em PDF');
            expect(pdf.atRisk).toBe(true);
            expect(pdf.progress).toBe(13);
            expect(pdf.detail.startsWith('Ritmo atual de 13 pts/sprint; necessário')).toBe(true);
        });

        it('uma milestone com ritmo suficiente não fica em risco', async () => {
            const res = await as(lumenProductManager).get('/api/products/4/milestones');
            const history = milestone(res.body, 'Histórico de versões');
            expect(history.atRisk).toBe(false);
            expect(history.progress).toBe(0);
            expect(history.detail).toBe('Dentro do ritmo previsto.');
        });

        it('uma milestone sem funcionalidades com story points não fica em risco', async () => {
            // no Nimbus Pay a Project Manager é a Inês
            const created = await as(productManager).post('/api/products/2/milestones')
                .send({ name: 'Lançamento sem releases', dueDate: dayFromToday(30) });
            expect(created.status).toBe(201);
            const res = await as(productManager).get('/api/products/2/milestones');
            const empty = milestone(res.body, 'Lançamento sem releases');
            expect(empty.atRisk).toBe(false);
            expect(empty.detail).toBe('Ainda sem funcionalidades com story points.');
        });

        it('a milestone do Atlas com pontos por fazer e a entrega perto está em risco', async () => {
            const res = await as(projectManager).get('/api/products/1/milestones');
            expect(milestone(res.body, 'Lançamento B2B').atRisk).toBe(true);
        });
    });

    describe('Alertas do Project Manager', () => {
        it('recebe um alerta por cada milestone em risco nos produtos que gere', async () => {
            const risks = await alerts(projectManager, 'risk');
            const b2b = risks.find((a) => a.milestoneName === 'Lançamento B2B');
            expect(b2b.productName).toBe('Atlas CRM');
            expect(b2b.link).toBe('/p/1/roadmap');
            expect(risks.every((a) => a.productName === 'Atlas CRM')).toBe(true);
        });

        it('recebe um alerta por cada pedido parado há mais de 7 dias', async () => {
            const stale = await alerts(projectManager, 'stale');
            const outlook = stale.find((a) => a.requestTitle === 'Sincronizar contactos com o Outlook');
            expect(outlook.status).toBe('submitted');
            expect(outlook.days).toBeGreaterThan(7);
            expect(outlook.limitDays).toBe(7);
            expect(outlook.link).toBe(`/p/1/requests?pedido=${outlook.requestId}`);
        });

        it('um pedido acabado de submeter não gera alerta', async () => {
            const created = await as(customer).post('/api/products/1/requests')
                .send({ title: 'Pedido sem alerta', description: 'Descrição', category: 'reports' });
            expect(created.status).toBe(201);
            const stale = await alerts(projectManager, 'stale');
            expect(stale.map((a) => a.requestTitle)).not.toContain('Pedido sem alerta');
        });

        it('não recebe alertas quando está tudo dentro do esperado', async () => {
            const created = await as(orbitProjectManager).post('/api/products/3/milestones')
                .send({ name: 'Lançamento na App Store', dueDate: dayFromToday(90) });
            expect(created.status).toBe(201);
            const res = await as(orbitProjectManager).get('/api/products/3/milestones');
            expect(milestone(res.body, 'Lançamento na App Store').atRisk).toBe(false);

            expect(await alerts(orbitProjectManager, 'risk')).toEqual([]);
            expect(await alerts(orbitProjectManager, 'stale')).toEqual([]);
        });

        it('só o Project Manager do produto recebe estes alertas', async () => {
            for (const token of [productManager, developer, customer]) {
                expect(await alerts(token, 'risk')).toEqual([]);
                expect(await alerts(token, 'stale')).toEqual([]);
            }
        });
    });
});
