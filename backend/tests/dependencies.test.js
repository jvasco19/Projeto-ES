import { describe, it, expect, beforeAll } from 'vitest';
import { api, as, login, users } from './helpers.js';

describe('Dependências e impacto de um atraso', () => {
    let projectManager, productManager, developer, customer;
    const url = (featureId) => `/api/products/1/features/${featureId}/dependencies`;
    const ids = (list) => list.map((f) => Number(f.id)).sort((a, b) => a - b);
    const names = (list) => list.map((x) => x.name).sort();

    beforeAll(async () => {
        projectManager = await login(users.projectManager);
        productManager = await login(users.productManager);
        developer = await login(users.developer);
        customer = await login(users.customer);
    });

    it('mostra as funcionalidades, sprints e releases afetados pelo atraso de uma funcionalidade', async () => {
        const res = await as(projectManager).get(url(4));
        expect(res.status).toBe(200);
        expect(res.body.feature.late).toBe(true);
        expect(ids(res.body.affected)).toEqual([2, 3, 5, 13]);
        expect(names(res.body.sprints)).toEqual(['Sprint 14', 'Sprint 15']);
        expect(names(res.body.releases)).toEqual(['v3.0', 'v3.1', 'v3.2']);
    });

    it('inclui as funcionalidades afetadas de forma indireta e indica o nível', async () => {
        const res = await as(projectManager).get(url(4));
        const level = (id) => res.body.affected.find((f) => Number(f.id) === id).level;
        expect(level(3)).toBe(1);
        expect(level(2)).toBe(2);
        expect(level(5)).toBe(2);
        expect(level(13)).toBe(3);
        expect(res.body.links).toHaveLength(4);
    });

    it('mostra de que funcionalidades depende e quais estão atrasadas', async () => {
        const res = await as(projectManager).get(url(3));
        expect(res.status).toBe(200);
        expect(ids(res.body.dependsOn)).toEqual([4]);
        expect(res.body.dependsOn[0].late).toBe(true);
        expect(ids(res.body.affected)).toEqual([2, 5, 13]);
    });

    it('uma funcionalidade dentro do prazo não está atrasada', async () => {
        const res = await as(projectManager).get(url(2));
        expect(res.body.feature.late).toBe(false);
        expect(ids(res.body.dependsOn)).toEqual([3]);
        expect(res.body.affected).toEqual([]);
    });

    it('uma funcionalidade sem dependências não tem ligações a outras', async () => {
        const res = await as(projectManager).get(url(6));
        expect(res.status).toBe(200);
        expect(res.body.dependsOn).toEqual([]);
        expect(res.body.affected).toEqual([]);
        expect(res.body.links).toEqual([]);
    });

    it('define que uma funcionalidade depende de outra', async () => {
        const res = await as(projectManager).post(url(6)).send({ dependsOnId: 7 });
        expect(res.status).toBe(200);
        expect(ids(res.body.dependsOn)).toEqual([7]);
        expect(ids(res.body.candidates)).not.toContain(7);
        const other = await as(projectManager).get(url(7));
        expect(ids(other.body.affected)).toEqual([6]);
    });

    it('se a B já depende da A, definir que a A depende da B dá erro de dependência circular e não é guardada', async () => {
        const res = await as(projectManager).post(url(4)).send({ dependsOnId: 3 });
        expect(res.status).toBe(409);
        expect(res.body.field).toBe('dependsOnId');
        expect(res.body.error).toContain('dependência circular');
        const after = await as(projectManager).get(url(4));
        expect(after.body.dependsOn).toEqual([]);
    });

    it('também deteta a dependência circular através de outras funcionalidades', async () => {
        const res = await as(projectManager).post(url(4)).send({ dependsOnId: 13 });
        expect(res.status).toBe(409);
        expect(res.body.error).toContain('dependência circular');
    });

    it('não guarda a mesma dependência duas vezes nem uma funcionalidade a depender de si própria', async () => {
        const repeated = await as(projectManager).post(url(6)).send({ dependsOnId: 7 });
        expect(repeated.status).toBe(409);
        const itself = await as(projectManager).post(url(6)).send({ dependsOnId: 6 });
        expect(itself.status).toBe(400);
        expect(itself.body.field).toBe('dependsOnId');
    });

    it('sem a funcionalidade de que depende dá 400 e se ela não existir dá 404', async () => {
        const empty = await as(projectManager).post(url(6)).send({});
        expect(empty.status).toBe(400);
        expect(empty.body.field).toBe('dependsOnId');
        const missing = await as(projectManager).post(url(6)).send({ dependsOnId: 9999 });
        expect(missing.status).toBe(404);
    });

    it('remove uma dependência', async () => {
        const res = await as(projectManager).delete(`${url(6)}/7`);
        expect(res.status).toBe(200);
        expect(res.body.dependsOn).toEqual([]);
        const again = await as(projectManager).delete(`${url(6)}/7`);
        expect(again.status).toBe(404);
    });

    it('só o Project Manager define dependências', async () => {
        const dev = await as(developer).post(url(6)).send({ dependsOnId: 7 });
        expect(dev.status).toBe(403);
        const pm = await as(productManager).post(url(6)).send({ dependsOnId: 7 });
        expect(pm.status).toBe(403);
    });

    it('um developer também vê as dependências', async () => {
        const res = await as(developer).get(url(4));
        expect(res.status).toBe(200);
    });

    it('um cliente não vê as dependências e sem sessão dá 401', async () => {
        const client = await as(customer).get(url(4));
        expect(client.status).toBe(403);
        const anonymous = await api.get(url(4));
        expect(anonymous.status).toBe(401);
    });

    it('uma funcionalidade que não existe dá 404 e um id inválido dá 400', async () => {
        const missing = await as(projectManager).get(url(9999));
        expect(missing.status).toBe(404);
        const invalid = await as(projectManager).get(url('abc'));
        expect(invalid.status).toBe(400);
        expect(invalid.body.field).toBe('featureId');
    });
});
