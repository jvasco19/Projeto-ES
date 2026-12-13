import { Router } from 'express';
import * as controller from './metrics.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { TEAM_ROLES } from '../../utils/constants.js';

export const metricsRouter = Router();

metricsRouter.get('/products/:productId/metrics',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.metrics
);

metricsRouter.get('/products/:productId/metrics/requests',
    requireAuth,
    requireRole('product_manager'),
    controller.requestMetrics
);
