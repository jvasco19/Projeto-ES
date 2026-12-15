import { describe, it, expect } from 'vitest';
import { api, as, login, sessionCookie, users } from './helpers.js';

describe('Autenticação', () => {
    it('regista uma conta nova e abre a sessão num cookie', async () => {
        const res = await api.post('/api/auth/register')
            .send({ name: 'Conta Teste', email: 'conta.teste@exemplo.pt', password: 'password123' });
        expect(res.status).toBe(201);
        expect(res.body.user.email).toBe('conta.teste@exemplo.pt');
        expect(sessionCookie(res)).toBeTruthy();
    });

    it('guarda a sessão num cookie HttpOnly e não devolve o token no corpo', async () => {
        const res = await api.post('/api/auth/login').send({ email: users.customer, password: 'password123' });
        expect(res.status).toBe(200);
        expect(res.body.token).toBeUndefined();
        const cookie = res.headers['set-cookie'].find((c) => c.startsWith('ws_session='));
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('SameSite=Strict');
        expect(cookie).toContain('Path=/api');
    });

    it('marca o cookie como Secure quando o pedido chega por HTTPS', async () => {
        const res = await api.post('/api/auth/login')
            .set('X-Forwarded-Proto', 'https')
            .send({ email: users.customer, password: 'password123' });
        const cookie = res.headers['set-cookie'].find((c) => c.startsWith('ws_session='));
        expect(cookie).toContain('Secure');
    });

    it('termina a sessão e apaga o cookie', async () => {
        const res = await as(await login(users.customer)).post('/api/auth/logout');
        expect(res.status).toBe(204);
        const cookie = res.headers['set-cookie'].find((c) => c.startsWith('ws_session='));
        expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
    });

    it('já não aceita o token no cabeçalho Authorization', async () => {
        const cookie = await login(users.customer);
        const token = cookie.slice('ws_session='.length);
        const res = await api.get('/api/auth/me').set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(401);
    });

    it('não regista duas contas com o mesmo email', async () => {
        const res = await api.post('/api/auth/register')
            .send({ name: 'Outra', email: users.customer, password: 'password123' });
        expect(res.status).toBe(409);
        expect(res.body.field).toBe('email');
    });

    it('recusa palavras-passe curtas', async () => {
        const res = await api.post('/api/auth/register')
            .send({ name: 'Curta', email: 'curta@exemplo.pt', password: '123' });
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('password');
    });

    it('recusa login com a palavra-passe errada', async () => {
        const res = await api.post('/api/auth/login').send({ email: users.customer, password: 'errada123' });
        expect(res.status).toBe(401);
    });

    it('devolve o utilizador e os produtos dele', async () => {
        const res = await as(await login(users.productManager)).get('/api/auth/me');
        expect(res.status).toBe(200);
        expect(res.body.user.email).toBe(users.productManager);
        expect(res.body.products.length).toBeGreaterThan(0);
    });

    it('recusa pedidos sem sessão', async () => {
        const res = await api.get('/api/me/requests');
        expect(res.status).toBe(401);
    });
});