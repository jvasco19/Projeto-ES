import { Router } from 'express';
import * as controller from './members.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { TEAM_ROLES } from '../../utils/constants.js';

export const membersRouter = Router();

membersRouter.get('/products/:productId/members',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.list
);

membersRouter.post('/products/:productId/members',
    requireAuth,
    requireRole('project_manager'),
    controller.invite
);

membersRouter.patch('/products/:productId/members/:userId',
    requireAuth,
    requireRole('project_manager'),
    controller.update
);

membersRouter.delete('/products/:productId/members/:userId',
    requireAuth,
    requireRole('project_manager'),
    controller.remove
);