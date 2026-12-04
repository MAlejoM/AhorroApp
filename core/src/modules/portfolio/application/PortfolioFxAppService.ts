import Decimal from 'decimal.js';
import {
  CURRENCY_SCALES,
  type CopilotSummaryDTO,
  type CreateAccountInput,
  type CurrencyCode,
  type FinancialAccountDTO,
  type FxRateDTO,
  type ReconcileAccountInput,
} from '@ahorroapp/shared';
import type { AppPrismaClient } from '../../../infrastructure/prisma/client';
import type { IFxRateProvider } from '../../../infrastructure/fx/IFxRateProvider';
import { NotFoundError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';
import { assertWorkspaceAccess } from '../../identity/application/workspaceAccess';
import { AllocationRule } from '../../allocation/domain/AllocationRule';
import { SavingsPlan } from '../../allocation/domain/SavingsPlan';
import { evaluateCoverageAlerts } from '../domain/CoverageAlertEvaluator';
import { calculateAccruedDailyYield } from '../domain/YieldCalculator';

export class PortfolioFxAppService {
  private readonly prisma: AppPrismaClient;
  private readonly fxProvider: IFxRateProvider;

  constructor(prisma: AppPrismaClient, fxProvider: IFxRateProvider) {
    this.prisma = prisma;
    this.fxProvider = fxProvider;
  }

  public async getFxRates(forceRefresh = false): Promise<FxRateDTO[]> {
    return this.fxProvider.getLatestRates(forceRefresh);
  }

  public async listAccounts(userId: string, workspaceId: string): Promise<FinancialAccountDTO[]> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const [accounts, mepRate, oficialRate] = await Promise.all([
      this.prisma.financialAccount.findMany({
        where: {
          workspaceId,
          OR: [{ visibility: 'WORKSPACE_SHARED' }, { ownerUserId: userId }],
        },
        include: { yieldProfile: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.fxProvider.getReferenceRate('MEP'),
      this.fxProvider.getReferenceRate('OFICIAL'),
    ]);

    const fxValuation = new Decimal(mepRate || oficialRate || '1600');
    const now = new Date();

    return accounts.map((acc) => this.mapAccount(acc, fxValuation, now));
  }

  public async createAccount(
    userId: string,
    workspaceId: string,
    input: CreateAccountInput,
  ): Promise<FinancialAccountDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const hasYield = Boolean(input.annualNominalRatePct && new Decimal(input.annualNominalRatePct).gt(0));
    const integrationLevel = hasYield ? 'AUTO_YIELD' : 'SMART_IMPORT_MANUAL';
    const now = new Date();

    const created = await this.prisma.financialAccount.create({
      data: {
        workspaceId,
        ownerUserId: userId,
        name: input.name,
        institution: input.institution,
        integrationLevel,
        visibility: input.visibility ?? 'PRIVATE_TO_OWNER',
        currency: input.currency,
        cachedBalance: input.initialBalance,
        isLiquidEmergency: input.isLiquidEmergency ?? false,
        lastReconciledAt: now,
        ...(hasYield
          ? {
              yieldProfile: {
                create: {
                  annualNominalRate: input.annualNominalRatePct ?? '0',
                  anchorBalance: input.initialBalance,
                  anchorDate: now,
                },
              },
            }
          : {}),
      },
      include: { yieldProfile: true },
    });

    const fxRate = new Decimal(await this.fxProvider.getReferenceRate('MEP'));
    return this.mapAccount(created, fxRate, now);
  }

  public async reconcileAccountBalance(
    userId: string,
    workspaceId: string,
    accountId: string,
    input: ReconcileAccountInput,
  ): Promise<FinancialAccountDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const account = await this.prisma.financialAccount.findFirst({
      where: {
        id: accountId,
        workspaceId,
        OR: [{ visibility: 'WORKSPACE_SHARED' }, { ownerUserId: userId }],
      },
      include: { yieldProfile: true },
    });

    if (!account) {
      throw new NotFoundError('Cuenta no encontrada', 'ACCOUNT_NOT_FOUND');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      if (account.yieldProfile) {
        await tx.yieldProfile.update({
          where: { id: account.yieldProfile.id },
          data: {
            anchorBalance: input.actualBalance,
            anchorDate: now,
            ...(input.annualNominalRatePct ? { annualNominalRate: input.annualNominalRatePct } : {}),
          },
        });
      } else if (input.annualNominalRatePct && new Decimal(input.annualNominalRatePct).gt(0)) {
        await tx.yieldProfile.create({
          data: {
            financialAccountId: account.id,
            annualNominalRate: input.annualNominalRatePct,
            anchorBalance: input.actualBalance,
            anchorDate: now,
          },
        });
      }

      return tx.financialAccount.update({
        where: { id: account.id },
        data: {
          cachedBalance: input.actualBalance,
          lastReconciledAt: now,
          ...(input.annualNominalRatePct && new Decimal(input.annualNominalRatePct).gt(0)
            ? { integrationLevel: 'AUTO_YIELD' }
            : {}),
        },
        include: { yieldProfile: true },
      });
    });

    const fxRate = new Decimal(await this.fxProvider.getReferenceRate('MEP'));
    return this.mapAccount(updated, fxRate, now);
  }

  public async getCopilotSummary(userId: string, workspaceId: string): Promise<CopilotSummaryDTO> {
    const membership = await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const [accounts, planRow, incomeEvents, rates] = await Promise.all([
      this.listAccounts(userId, workspaceId),
      this.prisma.savingsPlan.findUnique({
        where: { workspaceId },
        include: {
          rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      this.prisma.incomeEvent.findMany({
        where: { workspaceId, status: 'ALLOCATED' },
        select: { companyReinvestmentUsd: true, companyReinvestmentArs: true },
      }),
      this.fxProvider.getLatestRates(),
    ]);

    const oficial = rates.find((r) => r.rateType === 'OFICIAL')?.sellRate ?? '1600.00';
    const mep = rates.find((r) => r.rateType === 'MEP')?.sellRate ?? oficial;

    let totalArs = new Decimal(0);
    let totalUsd = new Decimal(0);
    let liquidArs = new Decimal(0);
    let usdPortfolio = new Decimal(0);
    let highestTna: Decimal | null = null;

    for (const acc of accounts) {
      totalArs = totalArs.plus(acc.estimatedArs);
      totalUsd = totalUsd.plus(acc.estimatedUsd);
      if (acc.isLiquidEmergency) {
        liquidArs = liquidArs.plus(acc.estimatedArs);
      }
      if (acc.currency === 'USD' || acc.currency === 'USDT') {
        usdPortfolio = usdPortfolio.plus(acc.estimatedBalance);
      }
      if (acc.annualNominalRatePct) {
        const tna = new Decimal(acc.annualNominalRatePct);
        if (!highestTna || tna.gt(highestTna)) {
          highestTna = tna;
        }
      }
    }

    let stage: CopilotSummaryDTO['stage'] = planRow?.stage ?? 'ONBOARDING';
    let targetEmergencyArs = new Decimal(0);

    if (planRow && planRow.rules[0]) {
      const rule = AllocationRule.create({
        fixedPct: planRow.rules[0].fixedPct.toFixed(2),
        freeSpendingPct: planRow.rules[0].freeSpendingPct.toFixed(2),
        savingsPct: planRow.rules[0].savingsPct.toFixed(2),
      });
      const planCurrency = planRow.currency === 'USD' ? 'USD' : 'ARS';
      const domainPlan = SavingsPlan.reconstitute(planRow.id, {
        workspaceId,
        stage: planRow.stage,
        targetEmergencyMonths: planRow.targetEmergencyMonths,
        fixedExpensesReference: Money.from(planRow.fixedExpensesReference.toFixed(2), planCurrency),
        rule,
      });

      const targetMoney = domainPlan.getTargetEmergencyAmount();
      targetEmergencyArs =
        planCurrency === 'USD'
          ? targetMoney.convert(oficial, 'ARS', 'MULTIPLY').toDecimal()
          : targetMoney.toDecimal();

      const liquidInPlanCurrency =
        planCurrency === 'USD'
          ? Money.from(liquidArs.toFixed(2), 'ARS').convert(oficial, 'USD', 'DIVIDE')
          : Money.from(liquidArs.toFixed(2), 'ARS');

      domainPlan.evaluateProgress(
        liquidInPlanCurrency,
        Money.from(usdPortfolio.toFixed(2), 'USD'),
      );

      if (domainPlan.stage !== planRow.stage) {
        stage = domainPlan.stage;
        await this.prisma.savingsPlan.update({
          where: { id: planRow.id },
          data: { stage },
        });
      }
    }

    const emergencyPct = targetEmergencyArs.gt(0)
      ? Decimal.min(100, liquidArs.dividedBy(targetEmergencyArs).times(100))
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0);

    let reinvestmentUsd = new Decimal(0);
    let reinvestmentArs = new Decimal(0);
    for (const ev of incomeEvents) {
      if (ev.companyReinvestmentUsd) {
        reinvestmentUsd = reinvestmentUsd.plus(ev.companyReinvestmentUsd.toFixed(2));
      }
      if (ev.companyReinvestmentArs) {
        reinvestmentArs = reinvestmentArs.plus(ev.companyReinvestmentArs.toFixed(2));
      }
    }

    const alerts = evaluateCoverageAlerts({
      stage,
      liquidEmergencyArs: liquidArs.toFixed(2),
      targetEmergencyArs: targetEmergencyArs.toFixed(2),
      highestFciTnaPct: highestTna ? highestTna.toFixed(2) : null,
      fxMonthlyChangePct: null,
    });

    return {
      workspaceId,
      workspaceType: membership.workspace.type,
      stage,
      totalPortfolioArs: totalArs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      totalPortfolioUsd: totalUsd.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      liquidEmergencyArs: liquidArs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      targetEmergencyArs: targetEmergencyArs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      emergencyProgressPct: emergencyPct.toFixed(2),
      companyReinvestmentTotalUsd: reinvestmentUsd.toFixed(2),
      companyReinvestmentTotalArs: reinvestmentArs.toFixed(2),
      referenceFxOficial: new Decimal(oficial).toFixed(2),
      referenceFxMep: new Decimal(mep).toFixed(2),
      alerts,
    };
  }

  private mapAccount(
    acc: {
      id: string;
      workspaceId: string;
      name: string;
      institution: FinancialAccountDTO['institution'];
      integrationLevel: FinancialAccountDTO['integrationLevel'];
      visibility: FinancialAccountDTO['visibility'];
      currency: string;
      cachedBalance: { toFixed: (d?: number) => string };
      isLiquidEmergency: boolean;
      lastReconciledAt: Date;
      yieldProfile: {
        annualNominalRate: { toFixed: (d?: number) => string };
        anchorBalance: { toFixed: (d?: number) => string };
        anchorDate: Date;
      } | null;
    },
    fxArsPerUsd: Decimal,
    now: Date,
  ): FinancialAccountDTO {
    const currency = (acc.currency as CurrencyCode) || 'ARS';
    const scale = CURRENCY_SCALES[currency] ?? 2;
    let estimated = new Decimal(acc.cachedBalance.toFixed(scale));
    let accrued = new Decimal(0);
    let tnaPct: string | null = null;
    let anchor = acc.cachedBalance.toFixed(scale);

    if (acc.yieldProfile && (currency === 'ARS' || currency === 'USD')) {
      tnaPct = acc.yieldProfile.annualNominalRate.toFixed(2);
      anchor = acc.yieldProfile.anchorBalance.toFixed(scale);
      const proj = calculateAccruedDailyYield(
        Money.from(anchor, currency),
        tnaPct,
        acc.yieldProfile.anchorDate,
        now,
      );
      estimated = proj.estimatedBalance.toDecimal();
      accrued = proj.accruedInterest.toDecimal();
    }

    const estimatedArs =
      currency === 'ARS'
        ? estimated
        : currency === 'USD' || currency === 'USDT'
          ? estimated.times(fxArsPerUsd)
          : new Decimal(0);

    const estimatedUsd =
      currency === 'USD' || currency === 'USDT'
        ? estimated
        : currency === 'ARS' && fxArsPerUsd.gt(0)
          ? estimated.dividedBy(fxArsPerUsd)
          : new Decimal(0);

    return {
      id: acc.id,
      workspaceId: acc.workspaceId,
      name: acc.name,
      institution: acc.institution,
      integrationLevel: acc.integrationLevel,
      visibility: acc.visibility,
      currency,
      anchorBalance: anchor,
      estimatedBalance: estimated.toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale),
      estimatedArs: estimatedArs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      estimatedUsd: estimatedUsd.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      isLiquidEmergency: acc.isLiquidEmergency,
      annualNominalRatePct: tnaPct,
      accruedSinceAnchor: accrued.toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale),
      lastReconciledAt: acc.lastReconciledAt.toISOString(),
    };
  }
}
