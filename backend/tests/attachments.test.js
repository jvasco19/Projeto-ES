import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { as, login, users } from './helpers.js';

describe('Anexos dos pedidos', () => {
    let customer, otherCustomer, pm, requestId;
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const attach = (token, buffer, filename, contentType) =>
        as(token).post(`/api/requests/${requestId}/attachments`).attach('file', buffer, { filename, contentType });

    beforeAll(async () => {
        customer = await login(users.customer);
        otherCustomer = await login(users.otherCustomer);
        pm = await login(users.productManager);
        requestId = (await as(customer).post('/api/products/1/requests')
            .send({ title: 'Pedido com anexo', description: 'Com uma imagem do erro', category: 'usability' })).body.id;
    });

    // retirar o pedido apaga também os ficheiros guardados
    afterAll(async () => {
        await as(customer).delete(`/api/requests/${requestId}`);
    });

    it('um anexo válido fica guardado no pedido e a equipa consegue abri-lo', async () => {
        const res = await attach(customer, png, 'erro no ecrã.png', 'image/png');
        expect(res.status).toBe(201);
        expect(res.body.fileName).toBe('erro no ecrã.png');

        const file = await as(pm).get(`/api/attachments/${res.body.id}`);
        expect(file.status).toBe(200);
        expect(file.headers['content-type']).toContain('image/png');
    });

    it('um formato não permitido dá erro e o ficheiro não é anexado', async () => {
        const res = await attach(customer, Buffer.from('PK'), 'dados.zip', 'application/zip');
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('file');
    });

    it('um ficheiro com mais de 5 MB dá erro e não é anexado', async () => {
        const big = Buffer.alloc(5 * 1024 * 1024 + 1);
        const res = await attach(customer, big, 'grande.pdf', 'application/pdf');
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('file');
        expect(res.body.error).toContain('5 MB');
    });

    it('sem ficheiro dá erro', async () => {
        const res = await as(customer).post(`/api/requests/${requestId}/attachments`);
        expect(res.status).toBe(400);
        expect(res.body.field).toBe('file');
    });

    it('outro cliente não anexa nem abre ficheiros do pedido', async () => {
        expect((await attach(otherCustomer, png, 'x.png', 'image/png')).status).toBe(403);
        const detail = await as(customer).get(`/api/me/requests/${requestId}`);
        const attachmentId = detail.body.attachments[0].id;
        expect((await as(otherCustomer).get(`/api/attachments/${attachmentId}`)).status).toBe(403);
    });
});
