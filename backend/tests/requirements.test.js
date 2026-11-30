import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Alterações aos requisitos', () => {
    let pm, developer, otherTeamDeveloper, customer;
    const story = (featureId) => `/api/products/1/features/${featureId}/story`;
    const versions = (featureId) => `${story(featureId)}/versions`;
    const changesOf = async (token, featureId) => {
        const res = await as(token).get('/api/me/notifications');
        return res.body.filter((n) => n.type === 'requirement' && Number(n.featureId) === featureId);
    };

    beforeAll(async () => {
        pm = await login(users.productManager);
        developer = await login(users.developer);
        otherTeamDeveloper = await login(users.otherTeamDeveloper);
        customer = await login(users.customer);
    });

    it('mostra o histórico de versões dos requisitos, da mais recente para a mais antiga', async () => {
        const res = await as(developer).get(versions(3));
        expect(res.status).toBe(200);
        expect(res.body.map((v) => v.version)).toEqual([3, 2, 1]);
        expect(res.body[0].criteria).toHaveLength(3);
        expect(res.body[0].changedBy).toBe('Inês Carvalho');
        expect(res.body[2].change).toBe('Versão inicial');
    });

    it('requisitos nunca alterados mostram apenas a versão inicial', async () => {
        const res = await as(developer).get(versions(2));
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(1);
        expect(res.body[0].version).toBe(1);
        expect(res.body[0].change).toBe('Versão inicial');
    });

    it('cada alteração à User Story cria uma nova versão com o que mudou', async () => {
        const res = await as(pm).patch(story(4)).send({ benefit: 'enviar os dados para a faturação todos os dias' });
        expect(res.status).toBe(200);
        const list = await as(developer).get(versions(4));
        expect(list.body[0].version).toBe(2);
        expect(list.body[0].change).toBe('Alterou o benefício');
        expect(list.body[0].benefit).toBe('enviar os dados para a faturação todos os dias');
        expect(list.body[1].benefit).not.toBe(list.body[0].benefit);
    });

    it('um developer da equipa da funcionalidade é notificado da alteração', async () => {
        const changes = await changesOf(developer, 4);
        expect(changes).toHaveLength(1);
        expect(changes[0].version).toBe(2);
        expect(changes[0].change).toBe('Alterou o benefício');
        expect(changes[0].link).toBe('/p/1/features/4?tab=history');
    });

    it('um developer de outra equipa e quem fez a alteração não são notificados', async () => {
        expect(await changesOf(otherTeamDeveloper, 4)).toHaveLength(0);
        expect(await changesOf(pm, 4)).toHaveLength(0);
    });

    it('adicionar, alterar e remover critérios também cria versões', async () => {
        const added = await as(pm).post(`${story(4)}/criteria`).send({ text: 'A API devolve os dados em JSON' });
        expect(added.status).toBe(201);
        const id = added.body.criteria.find((c) => c.text === 'A API devolve os dados em JSON').id;
        await as(pm).patch(`${story(4)}/criteria/${id}`).send({ text: 'A API devolve os dados em JSON e CSV' });
        await as(pm).delete(`${story(4)}/criteria/${id}`);
        const list = await as(developer).get(versions(4));
        expect(list.body.slice(0, 3).map((v) => v.change)).toEqual([
            'Removeu o critério "A API devolve os dados em JSON e CSV"',
            'Alterou o critério para "A API devolve os dados em JSON e CSV"',
            'Adicionou o critério "A API devolve os dados em JSON"',
        ]);
        expect(list.body[1].criteria).toContain('A API devolve os dados em JSON e CSV');
        expect(list.body[0].criteria).not.toContain('A API devolve os dados em JSON e CSV');
    });

    it('guardar sem alterações não cria uma versão nova', async () => {
        const before = await as(developer).get(versions(4));
        await as(pm).patch(story(4)).send({ benefit: 'enviar os dados para a faturação todos os dias' });
        const after = await as(developer).get(versions(4));
        expect(after.body).toHaveLength(before.body.length);
    });

    it('uma funcionalidade sem User Story ainda não tem versões', async () => {
        const res = await as(developer).get(versions(1));
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
    });

    it('um cliente não vê o histórico e sem sessão dá 401', async () => {
        const client = await as(customer).get(versions(3));
        expect(client.status).toBe(403);
        const anonymous = await api.get(versions(3));
        expect(anonymous.status).toBe(401);
    });

    it('uma funcionalidade que não existe dá 404', async () => {
        const res = await as(developer).get(versions(9999));
        expect(res.status).toBe(404);
    });
});
