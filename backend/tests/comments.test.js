import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('Comentários e menções na discussão da User Story', () => {
    let pm, developer, customer, beatriz;
    const comments = '/api/products/1/features/3/comments';

    // menções que o utilizador recebeu nesta discussão
    async function mentionsOf(token) {
        const res = await as(token).get('/api/me/notifications');
        return res.body.filter((n) => n.type === 'mention' && Number(n.featureId) === 3);
    }

    beforeAll(async () => {
        pm = await login(users.productManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
        beatriz = await login('beatriz.costa@exemplo.pt');
    });

    it('o comentário fica guardado na discussão com o autor e a data', async () => {
        const res = await as(developer).post(comments).send({ body: 'O limite aplica-se por folha ou por ficheiro?' });
        expect(res.status).toBe(201);

        const list = await as(pm).get(comments);
        expect(list.status).toBe(200);
        const last = list.body.at(-1);
        expect(last.body).toBe('O limite aplica-se por folha ou por ficheiro?');
        expect(last.authorName).toBe('Rui Matos');
        expect(last.createdAt).toBeTruthy();
        expect(last.mine).toBe(false);
    });

    it('um comentário vazio dá erro e não é guardado', async () => {
        const before = await as(pm).get(comments);
        const res = await as(pm).post(comments).send({ body: '   ' });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('body');

        const after = await as(pm).get(comments);
        expect(after.body.length).toBe(before.body.length);
    });

    it('mencionar membros da equipa notifica-os, mesmo sem acentos e com pontuação', async () => {
        const res = await as(pm).post(comments).send({ body: '@Rui, @beatriz vejam isto. É por folha.' });
        expect(res.status).toBe(201);

        const forRui = await mentionsOf(developer);
        expect(forRui.length).toBe(1);
        expect(forRui[0].authorName).toBe('Inês Carvalho');
        expect(forRui[0].link).toBe('/p/1/features/3?tab=talk');
        expect((await mentionsOf(beatriz)).length).toBe(1);
    });

    it('quem escreve não é notificado da própria menção', async () => {
        const res = await as(pm).post(comments).send({ body: 'Nota para mim, @Inês: rever amanhã' });
        expect(res.status).toBe(201);
        expect((await mentionsOf(pm)).length).toBe(0);
    });

    it('mencionar quem não é da equipa avisa, não guarda e não notifica ninguém', async () => {
        const before = await as(pm).get(comments);
        const res = await as(pm).post(comments).send({ body: '@Rui fala com o @Zé sobre isto' });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('body');
        expect(res.body.error).toContain('@Zé');

        const after = await as(pm).get(comments);
        expect(after.body.length).toBe(before.body.length);
        expect((await mentionsOf(developer)).length).toBe(1);
    });

    it('um cliente do produto não pode ser mencionado', async () => {
        const res = await as(pm).post(comments).send({ body: '@Marta confirmas?' });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('body');
    });

    it('o cliente não vê nem escreve na discussão', async () => {
        expect((await as(customer).get(comments)).status).toBe(403);
        expect((await as(customer).post(comments).send({ body: 'Olá' })).status).toBe(403);
    });

    it('uma funcionalidade sem User Story não tem discussão', async () => {
        const list = await as(pm).get('/api/products/1/features/1/comments');
        expect(list.status).toBe(200);
        expect(list.body).toEqual([]);

        const res = await as(pm).post('/api/products/1/features/1/comments').send({ body: 'Olá' });
        expect(res.status).toBe(409);
    });

    it('só o autor pode apagar o seu comentário', async () => {
        const created = await as(developer).post(comments).send({ body: 'Comentário para apagar' });
        const mine = created.body.at(-1);
        expect(mine.mine).toBe(true);

        const denied = await as(pm).delete(`${comments}/${mine.id}`);
        expect(denied.status).toBe(403);

        const res = await as(developer).delete(`${comments}/${mine.id}`);
        expect(res.status).toBe(200);
        expect(res.body.some((c) => c.id === mine.id)).toBe(false);
    });
});