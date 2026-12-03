import { Router } from 'express';
import type { IHealthChecker } from '@ahorroapp/core';
import { HealthController } from '../controllers/HealthController';
import { createCronGuard } from '../middlewares/cronGuard';

export interface RoutesDependencies {
  healthChecker: IHealthChecker;
  cronSecret: string;
  nowSecondsFn?: () => number;
}

export function createApiRouter(deps: RoutesDependencies): Router {
  const router = Router();
  const healthController = new HealthController(deps.healthChecker);
  const cronGuard = createCronGuard(deps.cronSecret, deps.nowSecondsFn);

  router.get('/health', healthController.check);

  router.post('/internal/cron/ping', cronGuard, (_req, res) => {
    res.status(200).json({ status: 'ok', receivedAt: new Date().toISOString() });
  });

  return router;
}
