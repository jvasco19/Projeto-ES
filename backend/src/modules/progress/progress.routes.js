import { Router } from 'express';
import * as controller from './progress.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';

const TEAM_ROLES = ['product_manager', 'project_manager', 'developer'];

export const progressRouter = Router();

progressRouter.get('/products/:productId/progress',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.progress
);
