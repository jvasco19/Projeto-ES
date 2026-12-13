import { Router } from 'express';
import * as controller from './releases.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';

const TEAM_ROLES = ['product_manager', 'project_manager', 'developer'];

export const releasesRouter = Router();

releasesRouter.get('/products/:productId/roadmap',
    requireAuth,
    requireRole('customer'),
    controller.roadmap
);

releasesRouter.get('/products/:productId/releases',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.list
);

releasesRouter.post('/products/:productId/releases',
    requireAuth,
    requireRole('project_manager'),
    controller.create
);

releasesRouter.get('/products/:productId/releases/:releaseId',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.detail
);

releasesRouter.patch('/products/:productId/releases/:releaseId',
    requireAuth,
    requireRole('project_manager'),
    controller.update
);

releasesRouter.delete('/products/:productId/releases/:releaseId',
    requireAuth,
    requireRole('project_manager'),
    controller.remove
);

releasesRouter.post('/products/:productId/releases/:releaseId/features',
    requireAuth,
    requireRole('project_manager'),
    controller.addFeature
);

releasesRouter.patch('/products/:productId/releases/:releaseId/features/:featureId',
    requireAuth,
    requireRole('project_manager'),
    controller.changeFeatureDates
);

releasesRouter.delete('/products/:productId/releases/:releaseId/features/:featureId',
    requireAuth,
    requireRole('project_manager'),
    controller.removeFeature
);