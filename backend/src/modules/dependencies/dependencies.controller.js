import * as service from './dependencies.service.js';

export async function dependencies(req, res) {
    const result = await service.dependencies(req.member.productId, req.params.featureId);
    res.json(result);
}
