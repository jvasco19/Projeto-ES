import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Progresso, Velocity e Burn-down', () => {
    let projectManager, developer, otherTeamDeveloper, customer;
    const url = (productId) => `/api/products/${productId}/progress`;
    const byName = (list, name) => list.find((s) => s.name === name);

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        otherTeamDeveloper = await login(users.otherTeamDeveloper);
        customer = await login(users.customer);
    });

    it('mostra a percentagem de conclusão de cada funcionalidade', async () => {
        const res = await as(projectManager).get(url(1));
        expect(res.status).toBe(200);
        expect(res.body.hasData).toBe(true);
        const progress = (id) => res.body.features.find((f) => Number(f.id) === id).progress;
        expect(progress(1)).toBe(100);
        expect(progress(6)).toBe(0);
        expect(res.body.features.every((f) => f.progress >= 0 && f.progress <= 100)).toBe(true);
    });

    it('a velocity tem os pontos planeados e concluídos de cada sprint já iniciado', async () => {
        const res = await as(projectManager).get(url(1));
        expect(res.body.velocity.map((s) => s.name)).toEqual(['Sprint 13', 'Sprint 14']);
        expect(byName(res.body.velocity, 'Sprint 13').completed).toBe(13);
        expect(byName(res.body.velocity, 'Sprint 14').planned).toBe(39);
    });

    it('sem trabalho concluído no sprint ativo os gráficos ficam a zero', async () => {
        const res = await as(projectManager).get(url(1));
        const burndown = res.body.burndown;
        expect(burndown.sprintName).toBe('Sprint 14');
        expect(burndown.completed).toBe(0);
        expect(byName(res.body.velocity, 'Sprint 14').completed).toBe(0);
        const known = burndown.days.filter((d) => d.remaining !== null);
        expect(known.every((d) => d.remaining === burndown.committed)).toBe(true);
    });

    it('o burn-down tem a linha ideal do início ao fim do sprint', async () => {
        const res = await as(projectManager).get(url(1));
        const days = res.body.burndown.days;
        expect(days).toHaveLength(14);
        expect(days[0].ideal).toBe(39);
        expect(days[13].ideal).toBe(0);
        expect(days[13].remaining).toBeNull();
    });

    it('quando uma funcionalidade do sprint é concluída os gráficos são atualizados', async () => {
        const statusUrl = '/api/products/1/features/9/status';
        const done = await as(otherTeamDeveloper).patch(statusUrl).send({ status: 'done' });
        expect(done.status).toBe(200);
        try {
            const res = await as(projectManager).get(url(1));
            expect(res.body.burndown.completed).toBe(5);
            expect(byName(res.body.velocity, 'Sprint 14').completed).toBe(5);
            const today = res.body.burndown.days.filter((d) => d.remaining !== null).at(-1);
            expect(today.remaining).toBe(34);
            expect(res.body.features.find((f) => Number(f.id) === 9).progress).toBe(100);
        } finally {
            await as(otherTeamDeveloper).patch(statusUrl).send({ status: 'in_review' });
        }
    });

    it('um projeto sem sprints não tem dados para apresentar', async () => {
        const res = await as(projectManager).get(url(2));
        expect(res.status).toBe(200);
        expect(res.body.hasData).toBe(false);
        expect(res.body.velocity).toEqual([]);
        expect(res.body.burndown).toBeNull();
    });

    it('um developer também vê o progresso', async () => {
        const res = await as(developer).get(url(1));
        expect(res.status).toBe(200);
    });

    it('um cliente não vê o progresso e sem sessão dá 401', async () => {
        const client = await as(customer).get(url(1));
        expect(client.status).toBe(403);
        const anonymous = await api.get(url(1));
        expect(anonymous.status).toBe(401);
    });
});
