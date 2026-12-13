import * as service from './sprints.service.js';

export async function list(req, res) {
    const sprints = await service.list(req.member.productId);
    res.json(sprints);
}

export async function create(req, res) {
    const sprint = await service.create(req.member.productId, req.body);
    res.status(201).json(sprint);
}

export async function update(req, res) {
    const sprint = await service.update(req.member.productId, req.params.sprintId, req.body);
    res.json(sprint);
}

export async function start(req, res) {
    const sprint = await service.start(req.member.productId, req.params.sprintId);
    res.json(sprint);
}

export async function remove(req, res) {
    await service.remove(req.member.productId, req.params.sprintId);
    res.status(204).end();
}

export async function detail(req, res) {
    const sprint = await service.detail(req.member.productId, req.params.sprintId);
    res.json(sprint);
}

export async function addFeature(req, res) {
    const sprint = await service.addFeature(req.member.productId, req.params.sprintId, req.body);
    res.json(sprint);
}

export async function removeFeature(req, res) {
    const sprint = await service.removeFeature(req.member.productId, req.params.sprintId, req.params.featureId);
    res.json(sprint);
}