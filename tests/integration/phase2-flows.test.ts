import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createContainer, NoopEmailSender } from '@ahorroapp/core';
import { createApp } from '@ahorroapp/back/src/http/app';
import { getTestDatabaseUrls } from '../helpers/test-db';

describe('Integration: Fase 2 & 2.5 E2E HTTP flows against real PostgreSQL', () => {
  const { databaseUrl, logsDatabaseUrl } = getTestDatabaseUrls();

  const container = createContainer({
    databaseUrl,
    logsDatabaseUrl,
    jwtSecret: 'test-jwt-secret-0123456789abcdef0123456789abcdef0123456789abcdef',
    masterEncryptionKey: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
    logLevel: 'info',
    logConsole: false,
    logToDb: false,
    logsFlushIntervalMs: 1000,
    logsBatchSize: 10,
    version: '0.1.0',
  });

  const emailSender = container.emailSender as NoopEmailSender;
  const webOrigin = 'http://localhost:8081';

  const app = createApp({
    healthChecker: container.healthChecker,
    logger: container.appLogger.logger,
    cronSecret: 'cron-secret-0123456789abcdef0123456789abcdef',
    cookieSecret: 'cookie-secret-0123456789abcdef0123456789abcdef',
    refreshTtlDays: 30,
    corsOrigins: [webOrigin],
    isProduction: false,
    trustProxy: false,
    globalRateLimitMax: 500,
    loginRateLimitMax: 50,
    skipLogPaths: ['/api/health'],
    jwtProvider: container.jwtProvider,
    authService: container.authService,
    workspaceService: container.workspaceService,
    incomeAllocationService: container.incomeAllocationService,
    portfolioFxService: container.portfolioFxService,
  });

  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(container.fxProvider, 'getLatestRates').mockResolvedValue([
      {
        rateType: 'OFICIAL',
        buyRate: '1000.00',
        sellRate: '1000.00',
        observedAt: '2026-03-31T15:00:00.000Z',
        source: 'dolarapi-mock',
      },
      {
        rateType: 'MEP',
        buyRate: '1200.00',
        sellRate: '1200.00',
        observedAt: '2026-03-31T15:00:00.000Z',
        source: 'dolarapi-mock',
      },
      {
        rateType: 'CCL',
        buyRate: '1250.00',
        sellRate: '1250.00',
        observedAt: '2026-03-31T15:00:00.000Z',
        source: 'dolarapi-mock',
      },
      {
        rateType: 'CRYPTO',
        buyRate: '1220.00',
        sellRate: '1220.00',
        observedAt: '2026-03-31T15:00:00.000Z',
        source: 'dolarapi-mock',
      },
    ]);

    vi.spyOn(container.fxProvider, 'getReferenceRate').mockImplementation(async (rateType) => {
      switch (rateType) {
        case 'OFICIAL':
          return '1000.00';
        case 'MEP':
          return '1200.00';
        case 'CCL':
          return '1250.00';
        case 'CRYPTO':
          return '1220.00';
      }
    });

    vi.spyOn(container.cryptoPriceProvider, 'getUsdPrices').mockResolvedValue({
      BTC: '90000.00',
      ETH: '3000.00',
    });
  });

  afterAll(async () => {
    await container.dispose();
  });

  function extractRefreshCookie(res: request.Response): string {
    const rawCookies = res.headers['set-cookie'];
    const cookies = Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : [];
    const match = cookies.find((c) => c.startsWith('ahorro_rt='));
    if (!match) {
      throw new Error('Expected Set-Cookie with ahorro_rt');
    }
    return match.split(';')[0] ?? match;
  }

  it('covers Auth Web Cookies, Email Verification, Shared Privacy, Portfolio Movements/FX/Stages, and Safe deleteAccount', async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const ownerEmail = `owner-${suffix}@ahorroapp.test`;
    const partnerEmail = `partner-${suffix}@ahorroapp.test`;
    const password1 = 'ClaveSegura123!';
    const password2 = 'NuevaClave456!';

    // 1. Register owner & verify email via NoopEmailSender token
    const regOwner = await request(app)
      .post('/api/auth/register')
      .send({
        email: ownerEmail,
        password: password1,
        displayName: 'Owner Test',
        baseCurrency: 'ARS',
      });
    expect(regOwner.status).toBe(201);
    const personalWorkspaceId = regOwner.body.workspaces[0].id as string;

    const ownerVerifyMail = emailSender.sent.find(
      (m) => m.kind === 'EMAIL_VERIFY' && m.to === ownerEmail,
    );
    expect(ownerVerifyMail).toBeDefined();

    const verifyOwnerRes = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: ownerVerifyMail!.token });
    expect(verifyOwnerRes.status).toBe(200);
    expect(verifyOwnerRes.body.verified).toBe(true);

    // 2. Web login -> refreshToken redacted in JSON + HttpOnly ahorro_rt cookie set
    const webLogin = await request(app)
      .post('/api/auth/login')
      .set('x-client-platform', 'web')
      .send({ email: ownerEmail, password: password1, deviceLabel: 'web-test' });
    expect(webLogin.status).toBe(200);
    expect(webLogin.body.refreshToken).toBe('');
    const cookie1 = extractRefreshCookie(webLogin);
    expect(webLogin.headers['set-cookie']).toBeDefined();

    let ownerToken = webLogin.body.accessToken as string;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.emailVerified).toBe(true);

    // 3. Web refresh rotation via Cookie + Origin, then replay attack detection on cookie1
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('x-client-platform', 'web')
      .set('Origin', webOrigin)
      .set('Cookie', cookie1)
      .send({});
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.refreshToken).toBe('');
    const cookie2 = extractRefreshCookie(refreshRes);
    expect(cookie2).not.toBe(cookie1);
    ownerToken = refreshRes.body.accessToken as string;

    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('x-client-platform', 'web')
      .set('Origin', webOrigin)
      .set('Cookie', cookie1)
      .send({});
    expect(replayRes.status).toBe(401);

    // Log in again on mobile/native mode and change password
    const nativeLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: ownerEmail, password: password1 });
    expect(nativeLogin.status).toBe(200);
    expect(nativeLogin.body.refreshToken.length).toBeGreaterThan(20);
    ownerToken = nativeLogin.body.accessToken as string;

    const changePwdRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ currentPassword: password1, newPassword: password2 });
    expect(changePwdRes.status).toBe(200);

    const oldPwdLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: ownerEmail, password: password1 });
    expect(oldPwdLogin.status).toBe(401);

    const newPwdLogin = await request(app)
      .post('/api/auth/login')
      .set('x-client-platform', 'web')
      .send({ email: ownerEmail, password: password2 });
    expect(newPwdLogin.status).toBe(200);
    ownerToken = newPwdLogin.body.accessToken as string;
    const ownerCookie = extractRefreshCookie(newPwdLogin);

    // 4. Personal Workspace: SavingsPlan, Accounts (ARS, USDT, BTC), Movements, Transfers, Reconcile, Hourly Pool, FreeSpending, Stage Confirmation
    const planRes = await request(app)
      .put(`/api/workspaces/${personalWorkspaceId}/savings-plan`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fixedExpensesReference: '100000',
        currency: 'ARS',
        targetEmergencyMonths: 3,
        fixedPct: '50',
        freeSpendingPct: '20',
        savingsPct: '30',
        emergencyShareOfSavingsPct: '100',
        usdShareOfSavingsPct: '0',
      });
    expect(planRes.status).toBe(200);

    const arsAccRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Mercado Pago ARS',
        institution: 'MERCADO_PAGO',
        currency: 'ARS',
        initialBalance: '350000',
        isLiquidEmergency: true,
        annualNominalRatePct: '36.5',
      });
    expect(arsAccRes.status).toBe(201);
    const arsAccountId = arsAccRes.body.account.id as string;

    const cashAccRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Caja Efectivo',
        institution: 'CASH',
        currency: 'ARS',
        initialBalance: '0',
        isLiquidEmergency: true,
      });
    expect(cashAccRes.status).toBe(201);
    const cashAccountId = cashAccRes.body.account.id as string;

    const usdtAccRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Binance USDT Earn',
        institution: 'BINANCE',
        currency: 'USDT',
        initialBalance: '100',
        isLiquidEmergency: false,
        annualNominalRatePct: '6',
      });
    expect(usdtAccRes.status).toBe(201);
    expect(usdtAccRes.body.account.estimatedArs).toBe('122000.00');

    const btcAccRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Binance BTC',
        institution: 'BINANCE',
        currency: 'BTC',
        initialBalance: '0.10000000',
        isLiquidEmergency: false,
      });
    expect(btcAccRes.status).toBe(201);
    expect(btcAccRes.body.account.estimatedUsd).toBe('9000.00');
    expect(btcAccRes.body.account.estimatedArs).toBe('10800000.00');

    // Movement + Transfer + Reconcile
    const movRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/accounts/${arsAccountId}/movements`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ kind: 'ADJUSTMENT', amount: '50000', note: 'Ingreso manual' });
    expect(movRes.status).toBe(200);

    const transferRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/accounts/transfer`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fromAccountId: arsAccountId,
        toAccountId: cashAccountId,
        amount: '50000',
        note: 'Retiro a efectivo',
      });
    expect(transferRes.status).toBe(200);

    const listMovs = await request(app)
      .get(`/api/workspaces/${personalWorkspaceId}/accounts/${arsAccountId}/movements`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listMovs.status).toBe(200);
    expect(listMovs.body.movements.length).toBeGreaterThanOrEqual(2);

    const reconcileAccRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/accounts/${arsAccountId}/reconcile`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ actualBalance: '360000', note: 'Arqueo real' });
    expect(reconcileAccRes.status).toBe(200);
    expect(reconcileAccRes.body.account.anchorBalance).toBe('360000.00');

    // Hourly Pool income with YYYY-MM-DD Argentina date (no UTC-3 shift to April)
    const srcRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/income-sources`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Consultoria Pool',
        kind: 'HOURLY_POOL',
        currency: 'USD',
        salesCommissionPct: '5',
        companyReinvestmentPct: '10',
        projects: [{ name: 'Cliente A', hourlyRateUsd: '25', fixedTeamHours: '100' }],
      });
    expect(srcRes.status).toBe(201);

    const incomeRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/incomes`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        incomeSourceId: srcRes.body.source.id,
        hoursWorked: '100',
        fxRateType: 'OFICIAL',
        occurredAt: '2026-03-31',
      });
    expect(incomeRes.status).toBe(201);
    expect(incomeRes.body.income.occurredAt.startsWith('2026-03-31')).toBe(true);

    // Free spending quick expense + reconcile
    const expenseRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/free-spending/expenses`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ amount: '15000', label: 'Cena' });
    expect(expenseRes.status).toBe(201);

    const freeRecRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/free-spending/reconcile`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ actualRemainingAmount: '200000', note: 'Ajuste libre' });
    expect(freeRecRes.status).toBe(200);
    expect(freeRecRes.body.remainingAmount).toBe('200000.00');

    // Read-only Copilot suggests stage without mutating DB until POST /stage
    const copilot1 = await request(app)
      .get(`/api/workspaces/${personalWorkspaceId}/copilot`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(copilot1.status).toBe(200);
    expect(copilot1.body.stage).toBe('ONBOARDING');
    expect(copilot1.body.suggestedNextStage).toBe('DIVERSIFYING');

    const confirmStageRes = await request(app)
      .post(`/api/workspaces/${personalWorkspaceId}/savings-plan/stage`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ targetStage: 'DIVERSIFYING' });
    expect(confirmStageRes.status).toBe(200);
    expect(confirmStageRes.body.plan.stage).toBe('DIVERSIFYING');

    // 5. Shared Workspace: Invitations, RBAC (MEMBER 403), PRIVATE_TO_OWNER exclusion, Goals & Safe deleteAccount
    const sharedRes = await request(app)
      .post('/api/workspaces/shared')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Pareja Finanzas', baseCurrency: 'ARS' });
    expect(sharedRes.status).toBe(201);
    const sharedWorkspaceId = sharedRes.body.workspace.id as string;

    const invRes = await request(app)
      .post(`/api/workspaces/${sharedWorkspaceId}/invitations`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ invitedEmail: partnerEmail });
    expect(invRes.status).toBe(201);
    const inviteMail = emailSender.sent.find(
      (m) => m.kind === 'WORKSPACE_INVITATION' && m.to === partnerEmail,
    );
    expect(inviteMail).toBeDefined();

    // Register & login Partner
    const regPartner = await request(app)
      .post('/api/auth/register')
      .send({
        email: partnerEmail,
        password: password1,
        displayName: 'Partner Test',
        baseCurrency: 'ARS',
      });
    expect(regPartner.status).toBe(201);
    const partnerToken = regPartner.body.accessToken as string;

    const acceptRes = await request(app)
      .post('/api/workspaces/invitations/accept')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ code: inviteMail!.token });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.workspace.role).toBe('MEMBER');

    // RBAC check: Partner (MEMBER) gets 403 on Owner-only actions
    const forbiddenSettings = await request(app)
      .patch(`/api/workspaces/${sharedWorkspaceId}/settings`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ canonicalFxRateType: 'CCL' });
    expect(forbiddenSettings.status).toBe(403);

    const forbiddenPlan = await request(app)
      .put(`/api/workspaces/${sharedWorkspaceId}/savings-plan`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({
        fixedExpensesReference: '50000',
        currency: 'ARS',
        targetEmergencyMonths: 3,
        fixedPct: '50',
        freeSpendingPct: '20',
        savingsPct: '30',
      });
    expect(forbiddenPlan.status).toBe(403);

    // Owner creates 1 WORKSPACE_SHARED + 1 PRIVATE_TO_OWNER account in Shared Workspace
    const sharedAccRes = await request(app)
      .post(`/api/workspaces/${sharedWorkspaceId}/accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Fondo Comun',
        institution: 'BANK',
        currency: 'ARS',
        initialBalance: '100000',
        visibility: 'WORKSPACE_SHARED',
      });
    expect(sharedAccRes.status).toBe(201);

    const privateInSharedRes = await request(app)
      .post(`/api/workspaces/${sharedWorkspaceId}/accounts`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Reserva Privada',
        institution: 'CASH',
        currency: 'USD',
        initialBalance: '500',
        visibility: 'PRIVATE_TO_OWNER',
      });
    expect(privateInSharedRes.status).toBe(201);

    const sharedCopilotOwner = await request(app)
      .get(`/api/workspaces/${sharedWorkspaceId}/copilot`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(sharedCopilotOwner.status).toBe(200);
    expect(sharedCopilotOwner.body.totalPortfolioArs).toBe('100000.00');

    const sharedCopilotPartner = await request(app)
      .get(`/api/workspaces/${sharedWorkspaceId}/copilot`)
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(sharedCopilotPartner.status).toBe(200);
    expect(sharedCopilotPartner.body.totalPortfolioArs).toBe('100000.00');

    // Shared goal + contributions from Owner & Partner
    const goalRes = await request(app)
      .post(`/api/workspaces/${sharedWorkspaceId}/goals`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Vacaciones', targetAmount: '200000', currency: 'ARS' });
    expect(goalRes.status).toBe(201);
    const goalId = goalRes.body.goal.id as string;

    const ownerContrib = await request(app)
      .post(`/api/workspaces/${sharedWorkspaceId}/goals/${goalId}/contributions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ amount: '40000', note: 'Aporte owner' });
    expect(ownerContrib.status).toBe(201);

    const partnerContrib = await request(app)
      .post(`/api/workspaces/${sharedWorkspaceId}/goals/${goalId}/contributions`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ amount: '20000', note: 'Aporte partner' });
    expect(partnerContrib.status).toBe(201);

    // Logout test on web before deleteAccount (need another login or just delete with current ownerToken; test logout on a fresh web login first? No, ownerToken is still valid even if cookie revoked — wait: logout revokes refresh cookie, ownerToken stays until expiry, so test logout + deleteAccount!)
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('x-client-platform', 'web')
      .set('Origin', webOrigin)
      .set('Cookie', ownerCookie)
      .send({});
    expect(logoutRes.status).toBe(204);

    // Owner deletes account
    const deleteRes = await request(app)
      .post('/api/account/delete')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ password: password2 });
    expect(deleteRes.status).toBe(204);

    const deletedLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: ownerEmail, password: password2 });
    expect(deletedLogin.status).toBe(401);

    // Partner still sees Shared Goal with preserved contributions (owner's has userId = null) & shared account transferred
    const partnerGoals = await request(app)
      .get(`/api/workspaces/${sharedWorkspaceId}/goals`)
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(partnerGoals.status).toBe(200);
    expect(partnerGoals.body.goals).toHaveLength(1);
    expect(partnerGoals.body.goals[0].currentAmount).toBe('60000.00');
    const orphanContrib = partnerGoals.body.goals[0].contributions.find(
      (c: { userId: string | null }) => c.userId === null,
    );
    expect(orphanContrib).toBeDefined();

    const partnerSharedAccounts = await request(app)
      .get(`/api/workspaces/${sharedWorkspaceId}/accounts`)
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(partnerSharedAccounts.status).toBe(200);
    expect(
      partnerSharedAccounts.body.accounts.some((a: { name: string }) => a.name === 'Fondo Comun'),
    ).toBe(true);
  });
});
