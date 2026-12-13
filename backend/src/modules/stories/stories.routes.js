import { Router } from 'express';
import * as controller from './stories.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { TEAM_ROLES } from '../../utils/constants.js';

export const storiesRouter = Router();

const team = [requireAuth, requireRole(...TEAM_ROLES)];
const pm = [requireAuth, requireRole('product_manager')];
const path = '/products/:productId/features/:featureId/story';

storiesRouter.get(path, ...team, controller.get);

storiesRouter.get(`${path}/versions`, ...team, controller.versions);

storiesRouter.post(path, ...pm, controller.create);

storiesRouter.patch(path, ...pm, controller.update);

storiesRouter.post(`${path}/criteria`, ...pm, controller.addCriterion);

storiesRouter.patch(`${path}/criteria/:criterionId`, ...pm, controller.updateCriterion);

storiesRouter.delete(`${path}/criteria/:criterionId`, ...pm, controller.removeCriterion);
