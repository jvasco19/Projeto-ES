import { Router } from 'express';
import * as controller from './products.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';

const TEAM_ROLES = ['product_manager', 'project_manager', 'developer'];

export const productsRouter = Router();

productsRouter.post('/products', requireAuth, controller.create);

productsRouter.get('/products/:productId',
    requireAuth,
    requireRole(...TEAM_ROLES),
    controller.get
);

productsRouter.patch('/products/:productId',
    requireAuth,
    requireRole('product_manager', 'project_manager'),
    controller.update
);

productsRouter.post('/products/:productId/link',
    requireAuth,
    requireRole('product_manager', 'project_manager'),
    controller.newLink
);

// aberto a quem ainda não tem sessão, para mostrar o produto antes de entrar
productsRouter.get('/links/:linkToken', controller.findByLink);

productsRouter.post('/links/:linkToken/follow', requireAuth, controller.follow);
