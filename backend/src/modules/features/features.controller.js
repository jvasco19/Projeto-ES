import * as service from './features.service.js';

export async function board(req, res) {
    const result = await service.board(req.member.productId, req.user.id, req.member.role);
    res.json(result);
}

export async function detail(req, res) {
    const feature = await service.detail(req.member.productId, req.user.id, req.member.role, req.params.featureId);
    res.json(feature);
}

export async function changeStatus(req, res) {
    const feature = await service.changeStatus(
        req.member.productId, req.user.id, req.member.role, req.params.featureId, req.body
    );
    res.json(feature);
}

export async function changeTeam(req, res) {
    const feature = await service.changeTeam(
        req.member.productId, req.user.id, req.member.role, req.params.featureId, req.body
    );
    res.json(feature);
}

export async function backlog(req, res) {
    const list = await service.backlog(req.member.productId);
    res.json(list);
}

export async function create(req, res) {
    const feature = await service.create(req.member.productId, req.user.id, req.body);
    res.status(201).json(feature);
}

export async function changePriority(req, res) {
    const list = await service.changePriority(req.member.productId, req.params.featureId, req.body);
    res.json(list);
}

export async function changePosition(req, res) {
    const list = await service.changePosition(req.member.productId, req.params.featureId, req.body);
    res.json(list);
}

export async function update(req, res) {
    const feature = await service.update(
        req.member.productId, req.user.id, req.member.role, req.params.featureId, req.body
    );
    res.json(feature);
}

export async function archive(req, res) {
    await service.archive(req.member.productId, req.user.id, req.params.featureId);
    res.status(204).end();
}

export async function changeAssignee(req, res) {
    const feature = await service.changeAssignee(
        req.member.productId, req.user.id, req.member.role, req.params.featureId, req.body
    );
    res.json(feature);
}

export async function changeEstimate(req, res) {
    const feature = await service.changeEstimate(
        req.member.productId, req.user.id, req.member.role, req.params.featureId, req.body
    );
    res.json(feature);
}

export async function suggestion(req, res) {
    const order = await service.suggestion(req.member.productId);
    res.json(order);
}

export async function acceptOrder(req, res) {
    const list = await service.acceptOrder(req.member.productId, req.body);
    res.json(list);
}