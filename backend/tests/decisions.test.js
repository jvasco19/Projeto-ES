import { describe, it, expect, beforeAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('Respostas às dúvidas e decisão oficial', () => {
    let pm, developer, question;
    const comments = '/api/products/1/features/4/comments';

    // resposta do Product Manager à dúvida, devolve a resposta criada
    async function reply(body) {
        const res = await as(pm).post(comments).send({ body, parentId: question.id });
        expect(res.status).toBe(201);
        return res.body.find((c) => c.id === question.id).replies.at(-1);
    }

    beforeAll(async () => {
        pm = await login(users.productManager);
        developer = await login(users.developer);
        const res = await as(developer).post(comments).send({ body: 'Os dados saem em JSON ou em CSV?' });
        question = res.body.at(-1);
    });

    it('a resposta fica na discussão, por baixo da dúvida', async () => {
        await reply('Em JSON. O CSV fica para mais tarde.');

        const list = await as(developer).get(comments);
        const thread = list.body.find((c) => c.id === question.id);
        expect(thread.replies.length).toBe(1);
        expect(thread.replies[0].body).toBe('Em JSON. O CSV fica para mais tarde.');
        expect(thread.replies[0].authorName).toBe('Inês Carvalho');
        expect(list.body.some((c) => c.body === 'Em JSON. O CSV fica para mais tarde.')).toBe(false);
    });

    it('uma resposta vazia dá erro e não é guardada', async () => {
        const res = await as(pm).post(comments).send({ body: '  ', parentId: question.id });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('body');

        const list = await as(pm).get(comments);
        expect(list.body.find((c) => c.id === question.id).replies.length).toBe(1);
    });

    it('não se responde a uma resposta nem a um comentário que não existe', async () => {
        const first = (await as(pm).get(comments)).body.find((c) => c.id === question.id).replies[0];

        const nested = await as(developer).post(comments).send({ body: 'Obrigado', parentId: first.id });
        expect(nested.status).toBe(400);
        expect(nested.body.field).toBe('parentId');

        const missing = await as(developer).post(comments).send({ body: 'Obrigado', parentId: 999999 });
        expect(missing.status).toBe(404);
    });

    it('fixar a própria resposta torna-a a decisão oficial, visível para toda a equipa', async () => {
        const answer = await reply('Decidido: JSON, com paginação de 100 registos.');

        const res = await as(pm).put(`${comments}/${answer.id}/official`);
        expect(res.status).toBe(200);

        const seen = await as(developer).get(comments);
        const official = seen.body.flatMap((c) => c.replies).filter((r) => r.isOfficial);
        expect(official.length).toBe(1);
        expect(official[0].body).toBe('Decidido: JSON, com paginação de 100 registos.');
    });

    it('fixar outra resposta substitui a decisão anterior', async () => {
        const answer = await reply('Afinal a paginação é de 50 registos.');
        await as(pm).put(`${comments}/${answer.id}/official`);

        const list = await as(pm).get(comments);
        const official = list.body.flatMap((c) => c.replies).filter((r) => r.isOfficial);
        expect(official.map((r) => r.id)).toEqual([answer.id]);
    });

    it('só se fixa uma resposta do próprio Product Manager', async () => {
        expect((await as(pm).put(`${comments}/${question.id}/official`)).status).toBe(409);

        const fromDeveloper = await as(developer).post(comments).send({ body: 'Eu acho que 50 chega', parentId: question.id });
        const theirs = fromDeveloper.body.find((c) => c.id === question.id).replies.at(-1);
        expect((await as(pm).put(`${comments}/${theirs.id}/official`)).status).toBe(403);
        expect((await as(developer).put(`${comments}/${theirs.id}/official`)).status).toBe(403);
    });

    it('quem fez a dúvida é notificado das respostas, mas não das suas', async () => {
        const res = await as(developer).get('/api/me/notifications');
        const replies = res.body.filter((n) => n.type === 'reply');
        expect(replies.length).toBe(3);
        expect(replies.every((n) => n.authorName === 'Inês Carvalho')).toBe(true);
        expect(replies[0].link).toBe('/p/1/features/4?tab=talk');

        const forPm = await as(pm).get('/api/me/notifications');
        expect(forPm.body.some((n) => n.type === 'reply')).toBe(false);
    });

    it('uma resposta que menciona o autor da dúvida conta só como menção', async () => {
        await reply('@Rui confirma se a paginação de 50 te serve.');

        const res = await as(developer).get('/api/me/notifications');
        expect(res.body.filter((n) => n.type === 'reply').length).toBe(3);
        expect(res.body.some((n) => n.type === 'mention' && n.body.startsWith('@Rui confirma'))).toBe(true);
    });

    it('desafixar deixa a funcionalidade sem decisão oficial', async () => {
        const list = await as(pm).get(comments);
        const official = list.body.flatMap((c) => c.replies).find((r) => r.isOfficial);

        const res = await as(pm).delete(`${comments}/${official.id}/official`);
        expect(res.status).toBe(200);
        expect(res.body.flatMap((c) => c.replies).some((r) => r.isOfficial)).toBe(false);
    });
});