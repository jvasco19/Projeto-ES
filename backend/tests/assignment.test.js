import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('Atribuição de funcionalidades às equipas', () => {
    let projectManager, pm, developer;
    const path = '/api/products/1/features/10/team';

    async function loadOf(teamName) {
        const res = await as(projectManager).get('/api/products/1/teams');
        return res.body.find((t) => t.name === teamName).load;
    }

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        pm = await login(users.productManager);
        developer = await login(users.developer);
    });

    // a funcionalidade volta a ficar sem equipa, como no seed
    afterAll(async () => {
        await as(projectManager).patch(path).send({ teamId: null });
    });

    it('a funcionalidade fica atribuída à equipa e a carga da equipa sobe', async () => {
        expect(await loadOf('Growth')).toBe(10);

        const res = await as(projectManager).patch(path).send({ teamId: 3 });
        expect(res.status).toBe(200);
        expect(res.body.teamName).toBe('Growth');
        expect(await loadOf('Growth')).toBe(18);
    });

    it('uma equipa que passa a capacidade pede confirmação e nada muda sem ela', async () => {
        const res = await as(projectManager).patch(path).send({ teamId: 1 });
        expect(res.status).toBe(409);
        expect(res.body.field).toBe('confirm');
        expect(res.body.error).toContain('sobrecarregada');
        expect(res.body.error).toContain('42 de 40');

        const feature = await as(projectManager).get('/api/products/1/features/10');
        expect(feature.body.teamName).toBe('Growth');
        expect(await loadOf('Core')).toBe(34);
    });

    it('com confirmação, a atribuição a uma equipa sobrecarregada é feita', async () => {
        const res = await as(projectManager).patch(path).send({ teamId: 1, confirm: true });
        expect(res.status).toBe(200);
        expect(res.body.teamName).toBe('Core');
        expect(await loadOf('Core')).toBe(42);
        expect(await loadOf('Growth')).toBe(10);
    });

    it('mudar de equipa substitui a anterior e fica registado no histórico', async () => {
        const res = await as(projectManager).patch(path).send({ teamId: 2 });
        expect(res.status).toBe(200);
        expect(res.body.teamName).toBe('Payments');
        expect(await loadOf('Core')).toBe(34);

        const last = res.body.teamLog[0];
        expect(last.fromTeam).toBe('Core');
        expect(last.toTeam).toBe('Payments');
        expect(last.changedBy).toBe('Tiago Ferreira');
        expect(last.changedAt).toBeTruthy();
        expect(res.body.teamLog.map((c) => c.toTeam)).toEqual(['Payments', 'Core', 'Growth']);
    });

    it('atribuir à mesma equipa ou a uma equipa de outro produto dá erro', async () => {
        const same = await as(projectManager).patch(path).send({ teamId: 2 });
        expect(same.status).toBe(400);
        expect(same.body.field).toBe('teamId');

        const other = await as(projectManager).patch(path).send({ teamId: 999999 });
        expect(other.status).toBe(400);
        expect(other.body.field).toBe('teamId');
    });

    it('só o Project Manager atribui equipas', async () => {
        expect((await as(pm).patch(path).send({ teamId: 3 })).status).toBe(403);
        expect((await as(developer).patch(path).send({ teamId: 3 })).status).toBe(403);
    });
});