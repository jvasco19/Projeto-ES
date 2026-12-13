import { Router } from 'express';
import * as controller from './comments.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { TEAM_ROLES } from '../../utils/constants.js';

export const commentsRouter = Router();

const team = [requireAuth, requireRole(...TEAM_ROLES)];
const productManager = [requireAuth, requireRole('product_manager')];
const path = '/products/:productId/features/:featureId/comments';

commentsRouter.get(path, ...team, controller.list);

commentsRouter.post(path, ...team, controller.create);

commentsRouter.delete(`${path}/:commentId`, ...team, controller.remove);

commentsRouter.put(`${path}/:commentId/official`, ...productManager, controller.pin);

commentsRouter.delete(`${path}/:commentId/official`, ...productManager, controller.unpin);