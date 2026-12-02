import * as service from './comments.service.js';

export async function list(req, res) {
    const result = await service.list(req.member.productId, req.params.featureId, req.user.id);
    res.json(result);
}

export async function create(req, res) {
    const result = await service.create(req.member.productId, req.params.featureId, req.user.id, req.body);
    res.status(201).json(result);
}

export async function remove(req, res) {
    const result = await service.remove(
        req.member.productId, req.params.featureId, req.params.commentId, req.user.id
    );
    res.json(result);
}

export async function pin(req, res) {
    const result = await service.pin(
        req.member.productId, req.params.featureId, req.params.commentId, req.user.id
    );
    res.json(result);
}

export async function unpin(req, res) {
    const result = await service.unpin(
        req.member.productId, req.params.featureId, req.params.commentId, req.user.id
    );
    res.json(result);
}