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

function parseName(value) {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name) throw new HttpError(400, 'Dá um nome ao produto', 'name');
    if (name.length > 80) throw new HttpError(400, 'O nome tem no máximo 80 caracteres', 'name');
    return name;
}

function parseDescription(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

async function findProductOr404(productId) {
    const product = await repo.findProduct(productId);
    if (!product) throw new HttpError(404, 'Produto não encontrado');
    return product;
}

async function findByLinkOr404(linkToken) {
    const product = typeof linkToken === 'string' ? await repo.findByLinkToken(linkToken) : null;
    if (!product) throw new HttpError(404, 'Este link já não é válido');
    return product;
}

// quem cria o produto fica como Product Manager
export async function create(userId, data = {}) {
    const name = parseName(data.name);
    const description = parseDescription(data.description);
    return repo.createWithOwner({ name, description, linkToken: newLinkToken(name) }, userId);
}

export async function get(productId) {
    return findProductOr404(productId);
}

// os campos que não forem enviados mantêm o valor atual
export async function update(productId, data = {}) {
    const product = await findProductOr404(productId);
    const name = data.name !== undefined ? parseName(data.name) : product.name;
    const description = data.description !== undefined ? parseDescription(data.description) : product.description;
    const updated = await repo.updateProduct(productId, name, description);
    return { ...updated, customers: product.customers };
}

// o link antigo deixa de funcionar
export async function newLink(productId) {
    const product = await findProductOr404(productId);
    const updated = await repo.updateLinkToken(productId, newLinkToken(product.name));
    return { ...updated, customers: product.customers };
}

export async function findByLink(linkToken) {
    return findByLinkOr404(linkToken);
}

// quem já é membro mantém o papel que tem
export async function follow(linkToken, userId) {
    const product = await findByLinkOr404(linkToken);
    const role = await repo.findRole(product.id, userId);
    if (role) return { product: { ...product, role }, created: false };
    await repo.addCustomer(product.id, userId);
    return { product: { ...product, role: 'customer' }, created: true };
}
