import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type {
  AuthAppService,
  IHealthChecker,
  IJwtProvider,
  ILogger,
  IncomeAllocationAppService,
  PortfolioFxAppService,
  WorkspaceAppService,
} from '@ahorroapp/core';
import { createErrorHandler } from '../middlewares/errorHandler';
import { createGlobalRateLimiter } from '../middlewares/rateLimiter';
import { createRequestLogger } from '../middlewares/requestLogger';
import type { RequestWithRawBody } from '../middlewares/cronGuard';
import { createApiRouter } from './routes';

export interface AppDependencies {
  healthChecker: IHealthChecker;
  logger: ILogger;
  cronSecret: string;
  corsOrigins: string[];
  isProduction: boolean;
  trustProxy: boolean;
  globalRateLimitMax: number;
  skipLogPaths: string[];
  nowSecondsFn?: () => number;
  loginRateLimitMax?: number;
  jwtProvider?: IJwtProvider;
  authService?: AuthAppService;
  workspaceService?: WorkspaceAppService;
  incomeAllocationService?: IncomeAllocationAppService;
  portfolioFxService?: PortfolioFxAppService;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  if (deps.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || deps.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as RequestWithRawBody).rawBody = buf.toString('utf8');
      },
    }),
  );

  app.use(createGlobalRateLimiter(deps.globalRateLimitMax));
  app.use(
    createRequestLogger({
      logger: deps.logger,
      skipPaths: deps.skipLogPaths,
    }),
  );

  app.use(
    '/api',
    createApiRouter({
      healthChecker: deps.healthChecker,
      cronSecret: deps.cronSecret,
      nowSecondsFn: deps.nowSecondsFn,
      loginRateLimitMax: deps.loginRateLimitMax,
      jwtProvider: deps.jwtProvider,
      authService: deps.authService,
      workspaceService: deps.workspaceService,
      incomeAllocationService: deps.incomeAllocationService,
      portfolioFxService: deps.portfolioFxService,
    }),
  );

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Ruta no encontrada',
      },
    });
  });

  app.use(createErrorHandler(deps.logger, deps.isProduction));

  return app;
}
