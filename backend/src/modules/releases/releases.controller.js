import * as service from './releases.service.js';

export async function roadmap(req, res) {
    const result = await service.roadmap(req.member.productId);
    res.json(result);
}

export async function list(req, res) {
    const releases = await service.list(req.member.productId);
    res.json(releases);
}

export async function create(req, res) {
    const release = await service.create(req.member.productId, req.body);
    res.status(201).json(release);
}

export async function update(req, res) {
    const release = await service.update(req.member.productId, req.params.releaseId, req.body);
    res.json(release);
}

export async function remove(req, res) {
    await service.remove(req.member.productId, req.params.releaseId);
    res.status(204).end();
}

export async function detail(req, res) {
    const release = await service.detail(req.member.productId, req.params.releaseId);
    res.json(release);
}

export async function addFeature(req, res) {
    const release = await service.addFeature(req.member.productId, req.params.releaseId, req.body, req.user.id);
    res.json(release);
}

export async function changeFeatureDates(req, res) {
    const release = await service.changeFeatureDates(req.member.productId, req.params.releaseId, req.params.featureId, req.body);
    res.json(release);
}

export async function removeFeature(req, res) {
    const release = await service.removeFeature(req.member.productId, req.params.releaseId, req.params.featureId);
    res.json(release);
}