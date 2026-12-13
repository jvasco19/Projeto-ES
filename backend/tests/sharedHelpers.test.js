import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

// validações e regras repetidas em vários módulos (ids, papéis da equipa, categorias, notificações)
describe('Validações partilhadas entre módulos', () => {
    let pm, projectManager, developer, customer;

    beforeAll(async () => {
        pm = await login(users.productManager);
        projectManager = await login(users.projectManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
    });

    it('um id que não é um inteiro positivo dá 400 em todos os módulos', async () => {
        const cases = [
            [developer, 'get', '/api/products/1/features/abc/comments', 'featureId'],
            [developer, 'delete', '/api/products/1/features/3/comments/abc', 'commentId'],
            [developer, 'get', '/api/products/1/features/0/dependencies', 'featureId'],
            [developer, 'get', '/api/products/1/features/-1', 'featureId'],
            [projectManager, 'patch', '/api/products/1/members/abc', 'userId'],
            [developer, 'get', '/api/products/1/releases/1.5', 'releaseId'],
            [developer, 'get', '/api/products/1/sprints/abc', 'sprintId'],
            [developer, 'get', '/api/products/1/features/abc/story', 'featureId'],
            [projectManager, 'patch', '/api/products/1/teams/abc', 'teamId'],
        ];
        for (const [token, method, url, field] of cases) {
            const res = await as(token)[method](url).send({});
            expect(res.status, url).toBe(400);
            expect(res.body, url).toEqual({ error: 'Id inválido', field });
        }
    });

    it('as rotas da equipa aceitam os três papéis da equipa e recusam o cliente', async () => {
        const urls = [
            '/api/products/1/board',
            '/api/products/1/members',
            '/api/products/1/teams',
            '/api/products/1/sprints',
            '/api/products/1/releases',
            '/api/products/1/milestones',
            '/api/products/1/progress',
            '/api/products/1/metrics',
            '/api/products/1/features/3/dependencies',
            '/api/products/1/features/3/comments',
            '/api/products/1/features/3/story',
        ];
        for (const url of urls) {
            for (const token of [pm, projectManager, developer]) {
                expect((await as(token).get(url)).status, url).toBe(200);
            }
            expect((await as(customer).get(url)).status, url).toBe(403);
        }
    });

    it('o convite só aceita papéis da equipa', async () => {
        const res = await as(projectManager).post('/api/products/1/members')
            .send({ email: users.otherCustomer, role: 'customer' });
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: 'Escolhe um papel válido', field: 'role' });
    });

    it('o pedido só aceita as categorias do enum', async () => {
        const invalid = await as(customer).post('/api/products/1/requests')
            .send({ title: 'Categoria inválida', description: 'Descrição', category: 'outra' });
        expect(invalid.status).toBe(400);
        expect(invalid.body).toEqual({ error: 'Escolhe uma categoria', field: 'category' });

        const created = await as(customer).post('/api/products/1/requests')
            .send({ title: 'Pedido com categoria', description: 'Descrição', category: 'security' });
        expect(created.status).toBe(201);
        expect(created.body.category).toBe('security');

        const triage = `/api/products/1/triage/${created.body.id}`;
        const wrong = await as(pm).patch(triage).send({ category: 'outra' });
        expect(wrong.status).toBe(400);
        expect(wrong.body).toEqual({ error: 'Escolhe uma categoria válida', field: 'category' });

        for (const category of ['reports', 'integrations', 'notifications', 'usability', 'performance', 'security', null]) {
            const res = await as(pm).patch(triage).send({ category });
            expect(res.status, String(category)).toBe(200);
            expect(res.body.category).toBe(category);
        }
    });

    it('menções e respostas chegam como notificações com o mesmo formato', async () => {
        const backlog = await as(pm).get('/api/products/1/backlog');
        const feature = backlog.body.find((f) => f.title === 'Filtros guardados nas listas');
        const comments = `/api/products/1/features/${feature.id}/comments`;

        // a Beatriz faz a dúvida (o Rui é contado noutros testes)
        const beatriz = await login('beatriz.costa@exemplo.pt');
        const asked = await as(beatriz).post(comments).send({ body: 'Pergunta sobre os filtros' });
        expect(asked.status).toBe(201);
        const question = asked.body.at(-1);

        const answered = await as(pm).post(comments).send({ body: 'Resposta, @Beatriz', parentId: question.id });
        expect(answered.status).toBe(201);
        const answer = answered.body.flatMap((c) => [c, ...(c.replies ?? [])]).find((c) => c.body === 'Resposta, @Beatriz');

        const mine = (await as(beatriz).get('/api/me/notifications')).body
            .filter((n) => Number(n.featureId) === Number(feature.id));
        const mention = mine.find((n) => n.type === 'mention');
        expect(mention).toEqual({
            id: `mention-${answer.id}`,
            type: 'mention',
            productId: mention.productId,
            featureId: mention.featureId,
            featureTitle: 'Filtros guardados nas listas',
            authorName: 'Inês Carvalho',
            body: 'Resposta, @Beatriz',
            createdAt: mention.createdAt,
            link: `/p/1/features/${feature.id}?tab=talk`,
        });
        // quem é mencionado na resposta não recebe também a notificação de resposta
        expect(mine.some((n) => n.type === 'reply')).toBe(false);

        const second = await as(pm).post(comments).send({ body: 'Outra resposta', parentId: question.id });
        expect(second.status).toBe(201);
        const reply = (await as(beatriz).get('/api/me/notifications')).body
            .find((n) => n.type === 'reply' && n.body === 'Outra resposta');
        expect(Object.keys(reply).sort()).toEqual(Object.keys(mention).sort());
        expect(reply.id).toMatch(/^reply-\d+$/);
        expect(reply.featureTitle).toBe('Filtros guardados nas listas');
        expect(reply.authorName).toBe('Inês Carvalho');
        expect(reply.link).toBe(`/p/1/features/${feature.id}?tab=talk`);
    });

    it('as escritas com várias tabelas ficam todas guardadas', async () => {
        const product = await as(developer).post('/api/products').send({ name: 'Produto transação' });
        expect(product.status).toBe(201);
        const me = await as(developer).get('/api/auth/me');
        expect(me.body.products.some((p) => p.id === product.body.id)).toBe(true);

        const created = await as(pm).post('/api/products/1/features').send({ title: 'Funcionalidade transação' });
        expect(created.status).toBe(201);
        const detail = await as(pm).get(`/api/products/1/features/${created.body.id}`);
        expect(detail.status).toBe(200);
        expect(detail.body.status).toBe('todo');
    });
});
