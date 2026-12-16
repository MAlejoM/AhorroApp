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
import { createAuthActionRateLimiter, createLoginRateLimiter } from '../middlewares/rateLimiter';

export interface RoutesDependencies {
  healthChecker: IHealthChecker;
  cronSecret: string;
  cookieSecret?: string;
  isProduction?: boolean;
  corsOrigins?: string[];
  refreshTtlDays?: number;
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
  router.get('/health/live', healthController.live);
  router.get('/health/ready', healthController.check);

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
    const authActionLimiter = createAuthActionRateLimiter(15);

    const authCtrl = new AuthController(deps.authService, {
      cookieSecret: deps.cookieSecret ?? deps.cronSecret,
      isProduction: deps.isProduction ?? false,
      corsOrigins: deps.corsOrigins ?? [],
      refreshTtlDays: deps.refreshTtlDays ?? 30,
    });
    const workspaceCtrl = new WorkspaceController(deps.workspaceService);
    const incomeCtrl = new IncomeController(deps.incomeAllocationService);
    const freeCtrl = new FreeSpendingController(deps.incomeAllocationService);
    const portfolioCtrl = new PortfolioController(deps.portfolioFxService);

    // Auth & Compliance In-App
    router.post('/auth/register', authActionLimiter, authCtrl.register);
    router.post('/auth/login', loginLimiter, authCtrl.login);
    router.post('/auth/refresh', authActionLimiter, authCtrl.refresh);
    router.post('/auth/logout', authActionLimiter, authCtrl.logout);
    router.post('/auth/verify-email', authActionLimiter, authCtrl.verifyEmail);
    router.post('/auth/resend-verification', authGuard, authActionLimiter, authCtrl.resendVerification);
    router.post('/auth/forgot-password', authActionLimiter, authCtrl.forgotPassword);
    router.post('/auth/reset-password', authActionLimiter, authCtrl.resetPassword);
    router.post('/auth/change-password', authGuard, authActionLimiter, authCtrl.changePassword);
    router.get('/auth/me', authGuard, authCtrl.me);
    router.patch('/auth/biometrics', authGuard, authCtrl.updateBiometrics);
    router.post('/account/delete', authGuard, authActionLimiter, authCtrl.deleteAccount);

    // Workspaces & Pareja
    router.get('/workspaces', authGuard, workspaceCtrl.listWorkspaces);
    router.post('/workspaces/shared', authGuard, workspaceCtrl.createSharedWorkspace);
    router.patch('/workspaces/:workspaceId/settings', authGuard, workspaceCtrl.updateWorkspaceSettings);
    router.get('/workspaces/:workspaceId/invitations', authGuard, workspaceCtrl.listInvitations);
    router.post('/workspaces/:workspaceId/invitations', authGuard, workspaceCtrl.createInvitation);
    router.post('/workspaces/:workspaceId/invitations/:invitationId/revoke', authGuard, workspaceCtrl.revokeInvitation);
    router.post('/workspaces/invitations/accept', authGuard, authActionLimiter, workspaceCtrl.acceptInvitation);
    router.get('/workspaces/:workspaceId/goals', authGuard, workspaceCtrl.listGoals);
    router.post('/workspaces/:workspaceId/goals', authGuard, workspaceCtrl.createGoal);
    router.post('/workspaces/:workspaceId/goals/:goalId/contributions', authGuard, workspaceCtrl.addContribution);

    // Savings Plan & Income Engine
    router.get('/workspaces/:workspaceId/savings-plan', authGuard, incomeCtrl.getSavingsPlan);
    router.put('/workspaces/:workspaceId/savings-plan', authGuard, incomeCtrl.configureSavingsPlan);
    router.post('/workspaces/:workspaceId/savings-plan/stage', authGuard, incomeCtrl.confirmSavingsStage);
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
    router.post('/workspaces/:workspaceId/accounts/transfer', authGuard, portfolioCtrl.transferAccounts);
    router.patch('/workspaces/:workspaceId/accounts/:accountId', authGuard, portfolioCtrl.updateAccount);
    router.delete('/workspaces/:workspaceId/accounts/:accountId', authGuard, portfolioCtrl.archiveAccount);
    router.post('/workspaces/:workspaceId/accounts/:accountId/reconcile', authGuard, portfolioCtrl.reconcileAccount);
    router.get('/workspaces/:workspaceId/accounts/:accountId/movements', authGuard, portfolioCtrl.listAccountMovements);
    router.post('/workspaces/:workspaceId/accounts/:accountId/movements', authGuard, portfolioCtrl.recordAccountMovement);
    router.get('/workspaces/:workspaceId/copilot', authGuard, portfolioCtrl.getCopilotSummary);
  }

  return router;
}
