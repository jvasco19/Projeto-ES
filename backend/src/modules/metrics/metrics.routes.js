import { Router } from 'express';
import * as controller from './metrics.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';

const TEAM_ROLES = ['product_manager', 'project_manager', 'developer'];

export const metricsRouter = Router();

metricsRouter.get('/products/:productId/metrics',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.metrics
);
