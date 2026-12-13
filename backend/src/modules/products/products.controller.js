import * as service from './products.service.js';

export async function create(req, res) {
    const product = await service.create(req.user.id, req.body);
    res.status(201).json(product);
}

export async function get(req, res) {
    const product = await service.get(req.member.productId);
    res.json(product);
}

export async function update(req, res) {
    const product = await service.update(req.member.productId, req.body);
    res.json(product);
}

export async function newLink(req, res) {
    const product = await service.newLink(req.member.productId);
    res.json(product);
}

export async function findByLink(req, res) {
    const product = await service.findByLink(req.params.linkToken);
    res.json(product);
}

export async function follow(req, res) {
    const { product, created } = await service.follow(req.params.linkToken, req.user.id);
    res.status(created ? 201 : 200).json(product);
}
