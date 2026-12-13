import { Router } from 'express';
import * as controller from './sprints.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';

const TEAM_ROLES = ['product_manager', 'project_manager', 'developer'];

export const sprintsRouter = Router();

sprintsRouter.get('/products/:productId/sprints',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.list
);

sprintsRouter.post('/products/:productId/sprints',
    requireAuth,
    requireRole('project_manager'),
    controller.create
);

sprintsRouter.get('/products/:productId/sprints/:sprintId',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.detail
);

sprintsRouter.patch('/products/:productId/sprints/:sprintId',
    requireAuth,
    requireRole('project_manager'),
    controller.update
);

sprintsRouter.delete('/products/:productId/sprints/:sprintId',
    requireAuth,
    requireRole('project_manager'),
    controller.remove
);

sprintsRouter.post('/products/:productId/sprints/:sprintId/start',
    requireAuth,
    requireRole('project_manager'),
    controller.start
);

sprintsRouter.post('/products/:productId/sprints/:sprintId/features',
    requireAuth,
    requireRole('product_manager'),
    controller.addFeature
);

sprintsRouter.delete('/products/:productId/sprints/:sprintId/features/:featureId',
    requireAuth,
    requireRole('product_manager'),
    controller.removeFeature
);