import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { requireAuth } from './middleware/requireAuth.js';
import { requireRole } from './middleware/requireRole.js';
import { requestsRouter } from './modules/requests/requests.routes.js';
import { triageRouter } from './modules/triage/triage.routes.js';
import { meRouter } from './modules/me/me.routes.js';
import { productsRouter } from './modules/products/products.routes.js';
import { milestonesRouter } from './modules/milestones/milestones.routes.js';
import { teamsRouter } from './modules/teams/teams.routes.js';
import { membersRouter } from './modules/members/members.routes.js';
import { storiesRouter } from './modules/stories/stories.routes.js';
import { featuresRouter } from './modules/features/features.routes.js';
import { sprintsRouter } from './modules/sprints/sprints.routes.js';
import { releasesRouter } from './modules/releases/releases.routes.js';
import { dependenciesRouter } from './modules/dependencies/dependencies.routes.js';
import { progressRouter } from './modules/progress/progress.routes.js';
import { commentsRouter } from './modules/comments/comments.routes.js';
import { metricsRouter } from './modules/metrics/metrics.routes.js';

export const app = express();

// no Render o HTTPS termina no proxy e assim o req.secure fica certo para o cookie da sessão
app.set('trust proxy', 1);
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ok: true});
});

app.use('/api/auth', authRouter);
app.use('/api/me', requireAuth, meRouter);

app.get('/api/products/:productId/my-role',
  requireAuth,
  requireRole('customer', 'product_manager', 'project_manager', 'developer'),
  (req, res) => res.json({role: req.member.role})
);

app.use('/api', requestsRouter);
app.use('/api', teamsRouter);
app.use('/api', productsRouter);
app.use('/api', milestonesRouter);
app.use('/api', triageRouter);
app.use('/api', membersRouter);
app.use('/api', storiesRouter);
app.use('/api', featuresRouter);
app.use('/api', sprintsRouter);
app.use('/api', releasesRouter);
app.use('/api', dependenciesRouter);
app.use('/api', progressRouter);
app.use('/api', commentsRouter);
app.use('/api', metricsRouter);

// no deploy o backend também serve o frontend compilado assim fica tudo no mesmo endereço
const frontendDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  // as páginas do React (como /p/1/backlog) recebem o index.html
  app.get('/{*page}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use((req, res) => {
  res.status(404).json({error: 'Rota não encontrada', field: null});
});

app.use(errorHandler);