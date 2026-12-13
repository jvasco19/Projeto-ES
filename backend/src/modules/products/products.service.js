import crypto from 'node:crypto';
import { HttpError } from '../../utils/HttpError.js';
import * as repo from './products.repository.js';

// link que a equipa partilha com os clientes
function newLinkToken(name) {
    const letters = [...name.normalize('NFD').toLowerCase()].filter((c) => c >= 'a' && c <= 'z');
    const prefix = letters.slice(0, 3).join('') || 'prd';
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `${prefix}-${code}`;
}

// quem cria o produto fica como Project Manager
export async function create(userId, data = {}) {
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name) throw new HttpError(400, 'Dá um nome ao produto', 'name');
    if (name.length > 80) throw new HttpError(400, 'O nome tem no máximo 80 caracteres', 'name');
    const description = typeof data.description === 'string' && data.description.trim() ? data.description.trim() : null;

    return repo.createWithOwner({ name, description, linkToken: newLinkToken(name) }, userId);
}
async function findByLinkOr404(token) {
    const product = typeof token === 'string' && token ? await repo.findByLinkToken(token) : null;
    if (!product) throw new HttpError(404, 'Este link já não é válido');
    return product;
}

export async function findByLink(token) {
    const product = await findByLinkOr404(token);
    return { id: product.id, name: product.name, description: product.description, color: product.color };
}

export async function joinByLink(userId, token) {
    const product = await findByLinkOr404(token);
    let role = await repo.findMemberRole(product.id, userId);
    if (!role) {
        await repo.addCustomer(product.id, userId);
        role = 'customer';
    }
    return { id: product.id, name: product.name, role };
}
