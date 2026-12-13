import { Router } from 'express';
import * as controller from './dependencies.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { TEAM_ROLES } from '../../utils/constants.js';

export const dependenciesRouter = Router();

dependenciesRouter.get('/products/:productId/features/:featureId/dependencies',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.dependencies
);

dependenciesRouter.post('/products/:productId/features/:featureId/dependencies',
    requireAuth,
    requireRole('project_manager'),
    controller.addDependency
);

dependenciesRouter.delete('/products/:productId/features/:featureId/dependencies/:dependsOnId',
    requireAuth,
    requireRole('project_manager'),
    controller.removeDependency
);
