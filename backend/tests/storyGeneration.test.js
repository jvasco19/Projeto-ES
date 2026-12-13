import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { api, as, login, users } from './helpers.js';
import { query } from '../src/db/pool.js';
import { mockControl } from '../src/ai/mock.js';

describe('Geração automática de User Stories', () => {
    let pm, developer, customer, requestId, originalDescription;
    const story = '/api/products/1/features/8/story';

    beforeAll(async () => {
        pm = await login(users.productManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
        const { rows } = await query(
            `SELECT r.id, r.description FROM features f JOIN feature_requests r ON r.id = f.request_id WHERE f.id = 8`
        );
        requestId = rows[0].id;
        originalDescription = rows[0].description;
    });

    afterAll(async () => {
        mockControl.mode = 'ok';
        await query('DELETE FROM user_stories WHERE feature_id = 8');
        await query('UPDATE feature_requests SET description = $1 WHERE id = $2', [originalDescription, requestId]);
    });

    it('com o serviço de IA indisponível mostra um erro e nenhuma User Story é criada', async () => {
        mockControl.mode = 'error';
        try {
            const res = await as(pm).post(`${story}/generate`);
            expect(res.status).toBe(503);
            expect(res.body.error).toContain('serviço de IA');
        } finally {
            mockControl.mode = 'ok';
        }
        const after = await as(pm).get(story);
        expect(after.body.story).toBeNull();
    });

    it('uma resposta inválida da IA também dá erro e nada fica guardado', async () => {
        mockControl.mode = 'invalid';
        try {
            const res = await as(pm).post(`${story}/generate`);
            expect(res.status).toBe(503);
        } finally {
            mockControl.mode = 'ok';
        }
        const after = await as(pm).get(story);
        expect(after.body.story).toBeNull();
    });

    it('com pouca informação no pedido mostra um erro sem chamar a IA', async () => {
        await query('UPDATE feature_requests SET description = $1 WHERE id = $2', ['Curto', requestId]);
        const calls = mockControl.calls;
        try {
            const res = await as(pm).post(`${story}/generate`);
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('pouca informação');
            expect(mockControl.calls).toBe(calls);
        } finally {
            await query('UPDATE feature_requests SET description = $1 WHERE id = $2', [originalDescription, requestId]);
        }
    });

    it('gera um rascunho com o papel, o objetivo e o benefício marcado como por confirmar', async () => {
        const res = await as(pm).post(`${story}/generate`);
        expect(res.status).toBe(201);
        expect(res.body.story.role).toBe('cliente');
        expect(res.body.story.goal).toBe('ver tudo o que aconteceu com um cliente');
        expect(res.body.story.benefit).toBe('resolver o problema descrito no pedido sem passos manuais');
        expect(res.body.story.state).toBe('draft');
        expect(res.body.story.aiGenerated).toBe(true);
        const versions = await as(developer).get(`${story}/versions`);
        expect(versions.body).toEqual([]);
    });

    it('enquanto for rascunho não se edita nem se acrescentam critérios e não se gera outra', async () => {
        expect((await as(pm).post(`${story}/generate`)).status).toBe(409);
        expect((await as(pm).patch(story).send({ goal: 'outra coisa' })).status).toBe(409);
        expect((await as(pm).post(`${story}/criteria`).send({ text: 'Um critério' })).status).toBe(409);
    });

    it('descartar o rascunho apaga-o', async () => {
        const res = await as(pm).delete(story);
        expect(res.status).toBe(200);
        expect(res.body.story).toBeNull();
    });

    it('depois de editar e confirmar o rascunho a User Story fica guardada', async () => {
        await as(pm).post(`${story}/generate`);
        const res = await as(pm).post(`${story}/confirm`).send({
            role: 'gestor de conta',
            goal: 'ver tudo o que aconteceu com um cliente',
            benefit: 'preparar as reuniões em poucos minutos',
        });
        expect(res.status).toBe(200);
        expect(res.body.story.state).toBe('confirmed');
        expect(res.body.story.role).toBe('gestor de conta');
        expect(res.body.story.benefit).toBe('preparar as reuniões em poucos minutos');
        const versions = await as(developer).get(`${story}/versions`);
        expect(versions.body.map((v) => v.change)).toEqual(['Versão inicial']);
        expect((await as(pm).delete(story)).status).toBe(409);
    });

    it('uma funcionalidade sem pedido de cliente gera o rascunho a partir do título', async () => {
        const path = '/api/products/1/features/7/story';
        const res = await as(pm).post(`${path}/generate`);
        expect(res.status).toBe(201);
        expect(res.body.request).toBeNull();
        expect(res.body.story.state).toBe('draft');
        expect(res.body.story.goal).toBe('ordenar listas por data de atualização');
        expect((await as(pm).delete(path)).status).toBe(200);
    });

    it('só o Product Manager gera User Stories', async () => {
        const path = '/api/products/1/features/7/story/generate';
        expect((await as(developer).post(path)).status).toBe(403);
        expect((await as(customer).post(path)).status).toBe(403);
        expect((await api.post(path)).status).toBe(401);
    });
});