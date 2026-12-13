import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('Editar, estimar, atribuir e arquivar funcionalidades', () => {
    let projectManager, pm, developer, otherDeveloper, customer;
    let productId, base, coreId, growthId, developerId, otherDeveloperId;

    async function newFeature(title) {
        const res = await as(pm).post(`${base}/features`).send({ title, description: 'Descrição inicial' });
        return res.body.id;
    }

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        pm = await login(users.productManager);
        developer = await login(users.developer);
        otherDeveloper = await login(users.otherTeamDeveloper);
        customer = await login(users.customer);

        const product = await as(projectManager).post('/api/products').send({ name: 'Produto das edições' });
        productId = product.body.id;
        base = `/api/products/${productId}`;
        await as(projectManager).post(`${base}/members`).send({ email: users.productManager, role: 'product_manager' });
        coreId = (await as(projectManager).post(`${base}/teams`).send({ name: 'Core', capacity: 40 })).body.id;
        growthId = (await as(projectManager).post(`${base}/teams`).send({ name: 'Growth', capacity: 40 })).body.id;
        developerId = (await as(projectManager).post(`${base}/members`).send({ email: users.developer, role: 'developer', teamId: coreId })).body.id;
        otherDeveloperId = (await as(projectManager).post(`${base}/members`).send({ email: users.otherTeamDeveloper, role: 'developer', teamId: growthId })).body.id;
        await as(customer).post(`/api/links/${product.body.linkToken}/follow`);
    });

    describe('título e descrição', () => {
        it('o Product Manager muda o título e a descrição, e a alteração fica guardada', async () => {
            const id = await newFeature('Exportar relatórios');
            const res = await as(pm).patch(`${base}/features/${id}`).send({ title: '  Exportar relatórios em PDF ', description: 'Com logótipo' });
            expect(res.status).toBe(200);
            expect(res.body.title).toBe('Exportar relatórios em PDF');
            expect(res.body.description).toBe('Com logótipo');

            const again = await as(developer).get(`${base}/features/${id}`);
            expect(again.body.title).toBe('Exportar relatórios em PDF');
            expect(again.body.createdAt).toBeTruthy();
        });

        it('uma descrição vazia fica sem descrição', async () => {
            const id = await newFeature('Filtros guardados');
            const res = await as(pm).patch(`${base}/features/${id}`).send({ title: 'Filtros guardados', description: '   ' });
            expect(res.status).toBe(200);
            expect(res.body.description).toBeNull();
        });

        it('o título é obrigatório', async () => {
            const id = await newFeature('Tema escuro');
            const res = await as(pm).patch(`${base}/features/${id}`).send({ title: '  ' });
            expect(res.status).toBe(400);
            expect(res.body.field).toBe('title');
        });

        it('só o Product Manager edita', async () => {
            const id = await newFeature('Atalhos');
            expect((await as(projectManager).patch(`${base}/features/${id}`).send({ title: 'X' })).status).toBe(403);
            expect((await as(developer).patch(`${base}/features/${id}`).send({ title: 'X' })).status).toBe(403);
            expect((await as(customer).patch(`${base}/features/${id}`).send({ title: 'X' })).status).toBe(403);
        });

        it('uma funcionalidade que não existe dá 404', async () => {
            expect((await as(pm).patch(`${base}/features/999999`).send({ title: 'X' })).status).toBe(404);
        });
    });

    describe('story points', () => {
        it('os developers estimam com valores de Fibonacci', async () => {
            const id = await newFeature('Pesquisa');
            const byDev = await as(developer).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 8 });
            expect(byDev.status).toBe(200);
            expect(byDev.body.storyPoints).toBe(8);

            const byOther = await as(otherDeveloper).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 5 });
            expect(byOther.body.storyPoints).toBe(5);

            const cleared = await as(developer).patch(`${base}/features/${id}/estimate`).send({ storyPoints: null });
            expect(cleared.body.storyPoints).toBeNull();
        });

        it('valores fora da sequência dão erro e só os developers estimam', async () => {
            const id = await newFeature('Importar CSV');
            const res = await as(developer).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 4 });
            expect(res.status).toBe(400);
            expect(res.body.field).toBe('storyPoints');
            expect((await as(pm).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 3 })).status).toBe(403);
            expect((await as(projectManager).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 3 })).status).toBe(403);
        });
    });

    describe('responsável', () => {
        let id;

        beforeAll(async () => {
            id = await newFeature('Notificações push');
            await as(projectManager).patch(`${base}/features/${id}/team`).send({ teamId: coreId });
        });

        it('o Project Manager atribui a alguém da equipa da funcionalidade', async () => {
            const res = await as(projectManager).patch(`${base}/features/${id}/assignee`).send({ assigneeId: developerId });
            expect(res.status).toBe(200);
            expect(Number(res.body.assigneeId)).toBe(Number(developerId));
            expect(res.body.assigneeName).toBe('Rui Matos');
        });

        it('o Project Manager não atribui a alguém de outra equipa', async () => {
            const res = await as(projectManager).patch(`${base}/features/${id}/assignee`).send({ assigneeId: otherDeveloperId });
            expect(res.status).toBe(400);
            expect(res.body.field).toBe('assigneeId');
        });

        it('um developer não se atribui a uma funcionalidade que já tem responsável', async () => {
            const res = await as(otherDeveloper).patch(`${base}/features/${id}/assignee`).send({ assigneeId: otherDeveloperId });
            expect(res.status).toBe(403);
        });

        it('o responsável pode deixar de o ser', async () => {
            const res = await as(developer).patch(`${base}/features/${id}/assignee`).send({ assigneeId: null });
            expect(res.status).toBe(200);
            expect(res.body.assigneeId).toBeNull();
        });

        it('um developer da equipa atribui-se a si próprio quando não há responsável', async () => {
            const res = await as(developer).patch(`${base}/features/${id}/assignee`).send({ assigneeId: developerId });
            expect(res.status).toBe(200);
            expect(res.body.assigneeName).toBe('Rui Matos');
        });

        it('um developer não atribui outra pessoa nem tira outro responsável', async () => {
            expect((await as(otherDeveloper).patch(`${base}/features/${id}/assignee`).send({ assigneeId: null })).status).toBe(403);
            const other = await newFeature('Exportar Excel');
            await as(projectManager).patch(`${base}/features/${other}/team`).send({ teamId: coreId });
            expect((await as(developer).patch(`${base}/features/${other}/assignee`).send({ assigneeId: otherDeveloperId })).status).toBe(403);
        });

        it('um developer de outra equipa não se atribui', async () => {
            const other = await newFeature('Auditoria');
            await as(projectManager).patch(`${base}/features/${other}/team`).send({ teamId: coreId });
            const res = await as(otherDeveloper).patch(`${base}/features/${other}/assignee`).send({ assigneeId: otherDeveloperId });
            expect(res.status).toBe(403);
        });

        it('sem equipa não há responsável a escolher', async () => {
            const other = await newFeature('Sem equipa');
            const res = await as(projectManager).patch(`${base}/features/${other}/assignee`).send({ assigneeId: developerId });
            expect(res.status).toBe(400);
            expect(res.body.field).toBe('assigneeId');
        });

        it('o Product Manager não escolhe responsáveis', async () => {
            expect((await as(pm).patch(`${base}/features/${id}/assignee`).send({ assigneeId: null })).status).toBe(403);
        });
    });

    describe('arquivar', () => {
        it('a funcionalidade arquivada sai do backlog e do board, mas continua acessível', async () => {
            const id = await newFeature('Relatório antigo');
            await as(projectManager).patch(`${base}/features/${id}/team`).send({ teamId: growthId });
            await as(developer).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 13 });
            const before = (await as(projectManager).get(`${base}/teams`)).body.find((t) => t.name === 'Growth').load;

            const res = await as(pm).post(`${base}/features/${id}/archive`);
            expect(res.status).toBe(204);

            const backlog = await as(pm).get(`${base}/backlog`);
            expect(backlog.body.map((f) => f.id)).not.toContain(id);
            const board = await as(developer).get(`${base}/board`);
            expect(board.body.features.map((f) => f.id)).not.toContain(id);
            const after = (await as(projectManager).get(`${base}/teams`)).body.find((t) => t.name === 'Growth').load;
            expect(after).toBe(before - 13);

            const detail = await as(pm).get(`${base}/features/${id}`);
            expect(detail.status).toBe(200);
            expect(detail.body.archivedAt).toBeTruthy();
        });

        it('uma funcionalidade arquivada já não muda', async () => {
            const id = await newFeature('Para arquivar');
            await as(pm).post(`${base}/features/${id}/archive`);
            expect((await as(pm).patch(`${base}/features/${id}`).send({ title: 'Outro' })).status).toBe(409);
            expect((await as(pm).post(`${base}/features/${id}/archive`)).status).toBe(409);
            expect((await as(developer).patch(`${base}/features/${id}/estimate`).send({ storyPoints: 3 })).status).toBe(409);
        });

        it('só o Product Manager arquiva', async () => {
            const id = await newFeature('Não arquivar');
            expect((await as(projectManager).post(`${base}/features/${id}/archive`)).status).toBe(403);
            expect((await as(developer).post(`${base}/features/${id}/archive`)).status).toBe(403);
        });
    });
});
