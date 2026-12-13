import * as service from './products.service.js';

export async function create(req, res) {
    const product = await service.create(req.user.id, req.body);
    res.status(201).json(product);
}
export async function findByLink(req, res) {
    const product = await service.findByLink(req.params.token);
    res.json(product);
}

export async function joinByLink(req, res) {
    const product = await service.joinByLink(req.user.id, req.params.token);
    res.json(product);
}
