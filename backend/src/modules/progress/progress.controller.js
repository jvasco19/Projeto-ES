import * as service from './progress.service.js';

export async function progress(req, res) {
    const result = await service.progress(req.member.productId);
    res.json(result);
}
