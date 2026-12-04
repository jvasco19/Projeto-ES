import * as service from './metrics.service.js';

export async function metrics(req, res) {
    const result = await service.metrics(req.member.productId);
    res.json(result);
}

export async function requestMetrics(req, res) {
    const result = await service.requestMetrics(req.member.productId);
    res.json(result);
}
