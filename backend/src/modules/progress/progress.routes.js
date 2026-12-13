import { Router } from 'express';
import * as controller from './progress.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { TEAM_ROLES } from '../../utils/constants.js';

export const progressRouter = Router();

progressRouter.get('/products/:productId/progress',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.progress
);
