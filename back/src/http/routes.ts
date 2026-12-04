import { Router } from 'express';
import type {
  AuthAppService,
  IHealthChecker,
  IJwtProvider,
  IncomeAllocationAppService,
  PortfolioFxAppService,
  WorkspaceAppService,
} from '@ahorroapp/core';
import { AuthController } from '../controllers/AuthController';
import { FreeSpendingController } from '../controllers/FreeSpendingController';
import { HealthController } from '../controllers/HealthController';
import { IncomeController } from '../controllers/IncomeController';
import { PortfolioController } from '../controllers/PortfolioController';
import { WorkspaceController } from '../controllers/WorkspaceController';
import { createAuthMiddleware } from '../middlewares/authMiddleware';
import { createCronGuard } from '../middlewares/cronGuard';
import { createLoginRateLimiter } from '../middlewares/rateLimiter';

export interface RoutesDependencies {
  healthChecker: IHealthChecker;
  cronSecret: string;
  nowSecondsFn?: () => number;
  jwtProvider?: IJwtProvider;
  loginRateLimitMax?: number;
  authService?: AuthAppService;
  workspaceService?: WorkspaceAppService;
  incomeAllocationService?: IncomeAllocationAppService;
  portfolioFxService?: PortfolioFxAppService;
}

export function createApiRouter(deps: RoutesDependencies): Router {
  const router = Router();
  const healthController = new HealthController(deps.healthChecker);
  const cronGuard = createCronGuard(deps.cronSecret, deps.nowSecondsFn);

  router.get('/health', healthController.check);

  router.post('/internal/cron/ping', cronGuard, (_req, res) => {
    res.status(200).json({ status: 'ok', receivedAt: new Date().toISOString() });
  });

  if (
    deps.jwtProvider &&
    deps.authService &&
    deps.workspaceService &&
    deps.incomeAllocationService &&
    deps.portfolioFxService
  ) {
    const authGuard = createAuthMiddleware(deps.jwtProvider);
    const loginLimiter = createLoginRateLimiter(deps.loginRateLimitMax ?? 5);

    const authCtrl = new AuthController(deps.authService);
    const workspaceCtrl = new WorkspaceController(deps.workspaceService);
    const incomeCtrl = new IncomeController(deps.incomeAllocationService);
    const freeCtrl = new FreeSpendingController(deps.incomeAllocationService);
    const portfolioCtrl = new PortfolioController(deps.portfolioFxService);

    // Auth & Compliance In-App
    router.post('/auth/register', authCtrl.register);
    router.post('/auth/login', loginLimiter, authCtrl.login);
    router.post('/auth/refresh', authCtrl.refresh);
    router.post('/auth/logout', authCtrl.logout);
    router.get('/auth/me', authGuard, authCtrl.me);
    router.patch('/auth/biometrics', authGuard, authCtrl.updateBiometrics);
    router.post('/account/delete', authGuard, authCtrl.deleteAccount);

    // Workspaces & Pareja
    router.get('/workspaces', authGuard, workspaceCtrl.listWorkspaces);
    router.post('/workspaces/shared', authGuard, workspaceCtrl.createSharedWorkspace);
    router.post('/workspaces/:workspaceId/invitations', authGuard, workspaceCtrl.createInvitation);
    router.post('/workspaces/invitations/accept', authGuard, workspaceCtrl.acceptInvitation);
    router.get('/workspaces/:workspaceId/goals', authGuard, workspaceCtrl.listGoals);
    router.post('/workspaces/:workspaceId/goals', authGuard, workspaceCtrl.createGoal);
    router.post('/workspaces/:workspaceId/goals/:goalId/contributions', authGuard, workspaceCtrl.addContribution);

    // Savings Plan & Income Engine
    router.get('/workspaces/:workspaceId/savings-plan', authGuard, incomeCtrl.getSavingsPlan);
    router.put('/workspaces/:workspaceId/savings-plan', authGuard, incomeCtrl.configureSavingsPlan);
    router.get('/workspaces/:workspaceId/income-sources', authGuard, incomeCtrl.listIncomeSources);
    router.post('/workspaces/:workspaceId/income-sources', authGuard, incomeCtrl.upsertIncomeSource);
    router.get('/workspaces/:workspaceId/incomes', authGuard, incomeCtrl.listIncomes);
    router.post('/workspaces/:workspaceId/incomes', authGuard, incomeCtrl.recordIncome);

    // Free Spending Budget
    router.get('/workspaces/:workspaceId/free-spending', authGuard, freeCtrl.getStatus);
    router.post('/workspaces/:workspaceId/free-spending/expenses', authGuard, freeCtrl.addExpense);
    router.post('/workspaces/:workspaceId/free-spending/reconcile', authGuard, freeCtrl.reconcile);

    // Portfolio, FCI Yield, FX & Copilot
    router.get('/fx/latest', authGuard, portfolioCtrl.getLatestFx);
    router.get('/workspaces/:workspaceId/accounts', authGuard, portfolioCtrl.listAccounts);
    router.post('/workspaces/:workspaceId/accounts', authGuard, portfolioCtrl.createAccount);
    router.post('/workspaces/:workspaceId/accounts/:accountId/reconcile', authGuard, portfolioCtrl.reconcileAccount);
    router.get('/workspaces/:workspaceId/copilot', authGuard, portfolioCtrl.getCopilotSummary);
  }

  return router;
}
