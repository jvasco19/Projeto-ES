import * as service from './dependencies.service.js';

export async function dependencies(req, res) {
    const result = await service.dependencies(req.member.productId, req.params.featureId);
    res.json(result);
}

export async function addDependency(req, res) {
    const result = await service.addDependency(req.member.productId, req.params.featureId, req.body);
    res.json(result);
}

export async function removeDependency(req, res) {
    const result = await service.removeDependency(req.member.productId, req.params.featureId, req.params.dependsOnId);
    res.json(result);
}
