import * as service from './sprints.service.js';

export async function list(req, res) {
    const sprints = await service.list(req.member.productId);
    res.json(sprints);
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