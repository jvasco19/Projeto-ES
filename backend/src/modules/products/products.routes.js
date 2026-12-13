import { Router } from 'express';
import * as controller from './products.controller.js';
import { requireAuth } from '../../middleware/requireAuth.js';

export const productsRouter = Router();

productsRouter.post('/products', requireAuth, controller.create);

productsRouter.get('/links/:token', controller.findByLink);

productsRouter.post('/links/:token/join', requireAuth, controller.joinByLink);
