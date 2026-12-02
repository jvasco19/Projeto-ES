import { Router } from 'express';
import * as controller from './comments.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';

export const commentsRouter = Router();

const team = [requireAuth, requireRole('product_manager', 'project_manager', 'developer')];
const path = '/products/:productId/features/:featureId/comments';

commentsRouter.get(path, ...team, controller.list);

commentsRouter.post(path, ...team, controller.create);

commentsRouter.delete(`${path}/:commentId`, ...team, controller.remove);