import Decimal from 'decimal.js';
import { describe, expect, it, vi } from 'vitest';
import {
  AccountDeletionRequest,
  AllocationRule,
  DateAR,
  DomainError,
  evaluateCoverageAlerts,
  ExchangeRate,
  IncomeEvent,
  Money,
  parseArgentinaInputDate,
  Percentage,
  PortfolioFxAppService,
  PrismaPortfolioRepository,
  SavingsPlan,
  toArgentinaDateKey,
  ValidationError,
  WorkspaceInvitation,
  type AppPrismaClient,
  type ICryptoPriceProvider,
  type IFxRateProvider,
} from '@ahorroapp/core';

describe('Subfase 2.5.3 Domain & Financial Fixes', () => {
  it('parses YYYY-MM-DD calendar strings without shifting to previous month in UTC-3', () => {
    const parsed = parseArgentinaInputDate('2026-04-01');
    expect(toArgentinaDateKey(parsed)).toBe('2026-04-01');

    const vo = DateAR.fromInput('2026-01-01');
    expect(vo.dateKey).toBe('2026-01-01');
    expect(() => parseArgentinaInputDate('2026-02-30')).toThrowError(ValidationError);
  });

  it('never produces negative savings residue in AllocationRule when savingsPct is 0', () => {
    const rule = AllocationRule.create({
      fixedPct: '50',
      freeSpendingPct: '50',
      savingsPct: '0',
    });

    const net = Money.from('0.01', 'ARS');
    const dist = rule.distribute(net);
    expect(dist.savings.isNegative()).toBe(false);
    expect(dist.savings.toFixed()).toBe('0.00');
    expect(dist.fixed.add(dist.freeSpending).add(dist.savings).equals(net)).toBe(true);
  });

  it('evaluates pure stage suggestions and validates explicit stage transitions', () => {
    const rule = AllocationRule.create({ fixedPct: '20', freeSpendingPct: '15', savingsPct: '65' });
    const plan = SavingsPlan.reconstitute('plan-1', {
      workspaceId: 'ws-1',
      stage: 'BUILDING_EMERGENCY_FUND',
      targetEmergencyMonths: 4,
      fixedExpensesReference: Money.from('100000', 'ARS'),
      rule,
    });

    expect(plan.suggestNextStage(Money.from('450000', 'ARS'), Money.zero('USD'))).toBe('DIVERSIFYING');
    expect(plan.stage).toBe('BUILDING_EMERGENCY_FUND'); // no mutation on suggest

    expect(() => plan.confirmStageTransition('WEALTH_GROWTH')).toThrowError(DomainError);
    plan.confirmStageTransition('DIVERSIFYING');
    expect(plan.stage).toBe('DIVERSIFYING');
  });

  it('triggers all three CoverageAlerts without prior stage mutation hiding them', () => {
    const reached = evaluateCoverageAlerts({
      stage: 'BUILDING_EMERGENCY_FUND',
      liquidEmergencyArs: '500000.00',
      targetEmergencyArs: '400000.00',
      highestFciTnaPct: '26.00',
      fxMonthlyChangePct: '5.00',
    });
    expect(reached.map((a) => a.alertType)).toEqual(
      expect.arrayContaining(['EMERGENCY_FUND_REACHED', 'FX_COVERAGE_WARNING']),
    );

    const low = evaluateCoverageAlerts({
      stage: 'DIVERSIFYING',
      liquidEmergencyArs: '300000.00',
      targetEmergencyArs: '400000.00',
      highestFciTnaPct: null,
      fxMonthlyChangePct: null,
    });
    expect(low.map((a) => a.alertType)).toContain('EMERGENCY_RESERVE_LOW');
  });

  it('enforces state machines and Value Object invariants on new DDD entities', () => {
    expect(() => Percentage.from('101')).toThrowError(ValidationError);
    expect(ExchangeRate.from('1618.5', 'MEP').rate).toBe('1618.500000');

    const inv = WorkspaceInvitation.reconstitute('inv-1', {
      workspaceId: 'ws-1',
      invitedEmail: 'partner@test.com',
      tokenHash: 'hash',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60_000),
    });
    inv.decline();
    expect(inv.status).toBe('DECLINED');
    expect(() => inv.revoke()).toThrowError(DomainError);

    const del = AccountDeletionRequest.createRequested('del-1', 'u-1', 'emailhash');
    expect(() => del.markCompleted()).toThrowError(DomainError);
    del.startPurging();
    del.markCompleted();
    expect(del.status).toBe('COMPLETED');

    const ev = IncomeEvent.createDraft('ev-1', 'ws-1', 'src-1', Money.from('1000', 'USD'), new Date());
    expect(() => ev.markAllocated()).toThrowError(DomainError);
    ev.confirm();
    ev.markAllocated();
    expect(() => ev.cancel()).toThrowError(DomainError);
  });

  it('values USDT with yield, BTC/ETH via ICryptoPriceProvider, and keeps GET /copilot pure & isolated in SHARED', async () => {
    const savingsPlanUpdate = vi.fn();
    const prismaMock = {
      workspaceMembership: {
        findUnique: vi.fn().mockResolvedValue({
          workspaceId: 'ws-shared',
          userId: 'u-1',
          role: 'OWNER',
          workspace: {
            id: 'ws-shared',
            type: 'SHARED',
            baseCurrency: 'ARS',
            canonicalFxRateType: 'MEP',
          },
        }),
      },
      financialAccount: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'acc-usdt',
            workspaceId: 'ws-shared',
            name: 'Binance Earn USDT',
            institution: 'BINANCE',
            integrationLevel: 'AUTO_YIELD',
            visibility: 'WORKSPACE_SHARED',
            currency: 'USDT',
            cachedBalance: new Decimal('1000.000000'),
            isLiquidEmergency: true,
            lastReconciledAt: new Date(Date.now() - 10 * 86400 * 1000),
            yieldProfile: {
              annualNominalRate: new Decimal('12.000000'),
              anchorBalance: new Decimal('1000.000000'),
              anchorDate: new Date(Date.now() - 10 * 86400 * 1000),
            },
          },
          {
            id: 'acc-btc',
            workspaceId: 'ws-shared',
            name: 'Cold Wallet BTC',
            institution: 'OTHER',
            integrationLevel: 'SMART_IMPORT_MANUAL',
            visibility: 'WORKSPACE_SHARED',
            currency: 'BTC',
            cachedBalance: new Decimal('0.10000000'),
            isLiquidEmergency: false,
            lastReconciledAt: new Date(),
            yieldProfile: null,
          },
        ]),
      },
      savingsPlan: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'plan-shared',
          workspaceId: 'ws-shared',
          stage: 'BUILDING_EMERGENCY_FUND',
          targetEmergencyMonths: 4,
          fixedExpensesReference: new Decimal('100000.00'),
          currency: 'ARS',
          rules: [
            {
              fixedPct: new Decimal('20'),
              freeSpendingPct: new Decimal('15'),
              savingsPct: new Decimal('65'),
            },
          ],
        }),
        update: savingsPlanUpdate,
      },
      incomeEvent: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      fxRate: {
        findFirst: vi.fn().mockResolvedValue({ sellRate: new Decimal('1200.000000') }),
      },
    } as unknown as AppPrismaClient;

    const fxProvider: IFxRateProvider = {
      getLatestRates: vi.fn().mockResolvedValue([
        { rateType: 'OFICIAL', buyRate: '1100', sellRate: '1150', observedAt: new Date().toISOString(), source: 'mock' },
        { rateType: 'MEP', buyRate: '1490', sellRate: '1500', observedAt: new Date().toISOString(), source: 'mock' },
        { rateType: 'CRYPTO', buyRate: '1510', sellRate: '1520', observedAt: new Date().toISOString(), source: 'mock' },
      ]),
      getReferenceRate: vi.fn().mockResolvedValue('1500.000000'),
    };

    const cryptoProvider: ICryptoPriceProvider = {
      getUsdPrices: vi.fn().mockResolvedValue({ BTC: '90000.00', ETH: '3000.00' }),
    };

    const service = new PortfolioFxAppService(new PrismaPortfolioRepository(prismaMock), fxProvider, cryptoProvider);
    const accounts = await service.listAccounts('u-1', 'ws-shared');
    const usdt = accounts.find((a) => a.id === 'acc-usdt');
    const btc = accounts.find((a) => a.id === 'acc-btc');

    expect(Number(usdt?.accruedSinceAnchor)).toBeGreaterThan(0);
    expect(btc?.estimatedUsd).toBe('9000.00');
    expect(btc?.estimatedArs).toBe('13680000.00'); // 9000 * 1520 CRYPTO FX

    const copilot = await service.getCopilotSummary('u-1', 'ws-shared');
    // SHARED query must filter exclusively WORKSPACE_SHARED accounts
    expect(prismaMock.financialAccount.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          visibility: 'WORKSPACE_SHARED',
          isArchived: false,
        }),
      }),
    );
    expect(savingsPlanUpdate).not.toHaveBeenCalled();
    expect(copilot.suggestedNextStage).toBe('DIVERSIFYING');
    expect(copilot.alerts.map((a) => a.alertType)).toEqual(
      expect.arrayContaining(['EMERGENCY_FUND_REACHED', 'FX_COVERAGE_WARNING']),
    );
  });
});
