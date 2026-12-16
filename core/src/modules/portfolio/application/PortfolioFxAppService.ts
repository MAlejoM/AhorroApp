import Decimal from 'decimal.js';
import {
  CURRENCY_SCALES,
  CreateAccountSchema,
  ReconcileAccountSchema,
  RecordAccountMovementSchema,
  TransferBetweenAccountsSchema,
  UpdateAccountSchema,
  type AccountMovementDTO,
  type CopilotSummaryDTO,
  type CreateAccountInput,
  type CurrencyCode,
  type FinancialAccountDTO,
  type FxRateDTO,
  type ReconcileAccountInput,
  type RecordAccountMovementInput,
  type TransferBetweenAccountsInput,
  type UpdateAccountInput,
} from '@ahorroapp/shared';
import { CoinGeckoCryptoPriceProvider } from '../../../infrastructure/fx/CoinGeckoCryptoPriceProvider';
import type { IFxRateProvider } from '../../../infrastructure/fx/IFxRateProvider';
import { parseArgentinaInputDate } from '../../../shared-kernel/Dates';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';
import { validateInput } from '../../../shared-kernel/validateInput';
import { AllocationRule } from '../../allocation/domain/AllocationRule';
import { SavingsPlan } from '../../allocation/domain/SavingsPlan';
import { evaluateCoverageAlerts } from '../domain/CoverageAlertEvaluator';
import type { ICryptoPriceProvider, SupportedCryptoSymbol } from '../domain/ICryptoPriceProvider';
import type { CanonicalFxRateType } from '../../identity/domain/Workspace';
import type {
  AccountMovementRecord,
  FinancialAccountRecord,
  IPortfolioRepository,
  PortfolioWorkspaceAccess,
} from '../domain/IPortfolioRepository';
import { calculateAccruedDailyYield } from '../domain/YieldCalculator';

interface ValuationContext {
  canonicalFx: Decimal;
  cryptoFx: Decimal;
  cryptoPrices: Record<SupportedCryptoSymbol, string>;
}

const DEFAULT_FALLBACK_FX = '1600.000000';

export class PortfolioFxAppService {
  private readonly portfolioRepo: IPortfolioRepository;
  private readonly fxProvider: IFxRateProvider;
  private readonly cryptoPriceProvider: ICryptoPriceProvider;

  constructor(
    portfolioRepo: IPortfolioRepository,
    fxProvider: IFxRateProvider,
    cryptoPriceProvider: ICryptoPriceProvider = new CoinGeckoCryptoPriceProvider(),
  ) {
    this.portfolioRepo = portfolioRepo;
    this.fxProvider = fxProvider;
    this.cryptoPriceProvider = cryptoPriceProvider;
  }

  public async getFxRates(forceRefresh = false): Promise<FxRateDTO[]> {
    return this.fxProvider.getLatestRates(forceRefresh);
  }

  public async listAccounts(userId: string, workspaceId: string): Promise<FinancialAccountDTO[]> {
    const membership = await this.requireAccess(userId, workspaceId);
    const canonicalType = membership.workspace.canonicalFxRateType;

    const [accounts, rates, cryptoPrices] = await Promise.all([
      this.portfolioRepo.listAccounts(workspaceId, {
        onlyWorkspaceShared: false,
        ownerUserId: userId,
      }),
      this.fxProvider.getLatestRates(),
      this.cryptoPriceProvider.getUsdPrices(['BTC', 'ETH']),
    ]);

    const ctx = this.buildValuationContext(rates, canonicalType, cryptoPrices);
    const now = new Date();
    return accounts.map((acc) => this.mapAccount(acc, ctx, now));
  }

  public async createAccount(
    userId: string,
    workspaceId: string,
    rawInput: CreateAccountInput,
  ): Promise<FinancialAccountDTO> {
    const input = validateInput(CreateAccountSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    const canonicalType = membership.workspace.canonicalFxRateType;

    const hasYield = Boolean(input.annualNominalRatePct && new Decimal(input.annualNominalRatePct).gt(0));
    const integrationLevel = hasYield ? 'AUTO_YIELD' : 'SMART_IMPORT_MANUAL';
    const now = new Date();

    const created = await this.portfolioRepo.createAccount({
      workspaceId,
      ownerUserId: userId,
      name: input.name,
      institution: input.institution,
      integrationLevel,
      visibility: input.visibility ?? 'PRIVATE_TO_OWNER',
      currency: input.currency,
      initialBalance: input.initialBalance,
      isLiquidEmergency: input.isLiquidEmergency ?? false,
      annualNominalRatePct: input.annualNominalRatePct,
      now,
    });

    const [rates, cryptoPrices] = await Promise.all([
      this.fxProvider.getLatestRates(),
      this.cryptoPriceProvider.getUsdPrices(['BTC', 'ETH']),
    ]);
    return this.mapAccount(created, this.buildValuationContext(rates, canonicalType, cryptoPrices), now);
  }

  public async updateAccount(
    userId: string,
    workspaceId: string,
    accountId: string,
    rawInput: UpdateAccountInput,
  ): Promise<FinancialAccountDTO> {
    const input = validateInput(UpdateAccountSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    const canonicalType = membership.workspace.canonicalFxRateType;

    const account = await this.requireAccessibleAccount(userId, workspaceId, accountId);
    const now = new Date();

    const updated = await this.portfolioRepo.updateAccount({
      account,
      name: input.name,
      institution: input.institution,
      isLiquidEmergency: input.isLiquidEmergency,
      visibility: input.visibility,
      annualNominalRatePct: input.annualNominalRatePct,
      now,
    });

    const [rates, cryptoPrices] = await Promise.all([
      this.fxProvider.getLatestRates(),
      this.cryptoPriceProvider.getUsdPrices(['BTC', 'ETH']),
    ]);
    return this.mapAccount(updated, this.buildValuationContext(rates, canonicalType, cryptoPrices), now);
  }

  public async archiveAccount(userId: string, workspaceId: string, accountId: string): Promise<void> {
    await this.requireAccess(userId, workspaceId);
    const account = await this.requireAccessibleAccount(userId, workspaceId, accountId);
    await this.portfolioRepo.archiveAccount(account.id);
  }

  public async reconcileAccountBalance(
    userId: string,
    workspaceId: string,
    accountId: string,
    rawInput: ReconcileAccountInput,
  ): Promise<FinancialAccountDTO> {
    const input = validateInput(ReconcileAccountSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    const canonicalType = membership.workspace.canonicalFxRateType;
    const account = await this.requireAccessibleAccount(userId, workspaceId, accountId);
    const now = new Date();

    const updated = await this.portfolioRepo.reconcileAccount({
      workspaceId,
      account,
      actualBalance: input.actualBalance,
      annualNominalRatePct: input.annualNominalRatePct,
      note: input.note?.trim() || 'Conciliacion de saldo',
      now,
    });

    const [rates, cryptoPrices] = await Promise.all([
      this.fxProvider.getLatestRates(),
      this.cryptoPriceProvider.getUsdPrices(['BTC', 'ETH']),
    ]);
    return this.mapAccount(updated, this.buildValuationContext(rates, canonicalType, cryptoPrices), now);
  }

  public async listAccountMovements(
    userId: string,
    workspaceId: string,
    accountId: string,
  ): Promise<AccountMovementDTO[]> {
    await this.requireAccess(userId, workspaceId);
    await this.requireAccessibleAccount(userId, workspaceId, accountId);

    const rows = await this.portfolioRepo.listAccountMovements(workspaceId, accountId);
    return rows.map((m) => this.mapMovement(m));
  }

  public async recordAccountMovement(
    userId: string,
    workspaceId: string,
    accountId: string,
    rawInput: RecordAccountMovementInput,
  ): Promise<FinancialAccountDTO> {
    const input = validateInput(RecordAccountMovementSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    const canonicalType = membership.workspace.canonicalFxRateType;
    const account = await this.requireAccessibleAccount(userId, workspaceId, accountId);

    const occurredAt = input.occurredAt ? parseArgentinaInputDate(input.occurredAt) : new Date();
    const scale = CURRENCY_SCALES[account.currency as CurrencyCode] ?? 2;
    const prevDec = new Decimal(account.cachedBalance);

    let deltaDec: Decimal;
    let nextDec: Decimal;

    if (input.newBalance !== undefined) {
      nextDec = new Decimal(input.newBalance);
      deltaDec = nextDec.minus(prevDec);
    } else if (input.amount !== undefined) {
      deltaDec = new Decimal(input.amount);
      nextDec = prevDec.plus(deltaDec);
    } else {
      throw new ValidationError('Debes indicar amount o newBalance', 'MOVEMENT_AMOUNT_REQUIRED');
    }

    if (nextDec.isNegative()) {
      throw new ValidationError('El saldo de la cuenta no puede quedar negativo', 'INSUFFICIENT_BALANCE');
    }

    const nextStr = nextDec.toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale);
    const now = new Date();

    const updated = await this.portfolioRepo.recordAccountMovement({
      workspaceId,
      account,
      kind: input.kind,
      delta: deltaDec.toString(),
      nextBalance: nextStr,
      note: input.note?.trim() || null,
      occurredAt,
      now,
    });

    const [rates, cryptoPrices] = await Promise.all([
      this.fxProvider.getLatestRates(),
      this.cryptoPriceProvider.getUsdPrices(['BTC', 'ETH']),
    ]);
    return this.mapAccount(updated, this.buildValuationContext(rates, canonicalType, cryptoPrices), now);
  }

  public async transferBetweenAccounts(
    userId: string,
    workspaceId: string,
    rawInput: TransferBetweenAccountsInput,
  ): Promise<{ fromAccount: FinancialAccountDTO; toAccount: FinancialAccountDTO }> {
    const input = validateInput(TransferBetweenAccountsSchema, rawInput);
    if (input.fromAccountId === input.toAccountId) {
      throw new ValidationError('La cuenta origen y destino deben ser distintas', 'SAME_ACCOUNT_TRANSFER');
    }

    const membership = await this.requireAccess(userId, workspaceId);
    const canonicalType = membership.workspace.canonicalFxRateType;

    const [fromAccount, toAccount] = await Promise.all([
      this.requireAccessibleAccount(userId, workspaceId, input.fromAccountId),
      this.requireAccessibleAccount(userId, workspaceId, input.toAccountId),
    ]);

    const debitDec = new Decimal(input.amount);
    if (debitDec.lte(0)) {
      throw new ValidationError('El monto de transferencia debe ser mayor a cero', 'INVALID_TRANSFER_AMOUNT');
    }

    const sameCurrency = fromAccount.currency === toAccount.currency;
    if (!sameCurrency && !input.targetAmount) {
      throw new ValidationError(
        'Debes indicar targetAmount para transferir entre monedas distintas',
        'TARGET_AMOUNT_REQUIRED',
      );
    }

    const creditDec = new Decimal(input.targetAmount ?? input.amount);
    const fromPrev = new Decimal(fromAccount.cachedBalance);
    const toPrev = new Decimal(toAccount.cachedBalance);
    const fromNext = fromPrev.minus(debitDec);

    if (fromNext.isNegative()) {
      throw new ValidationError('Saldo insuficiente en la cuenta origen', 'INSUFFICIENT_BALANCE');
    }

    const fromScale = CURRENCY_SCALES[fromAccount.currency as CurrencyCode] ?? 2;
    const toScale = CURRENCY_SCALES[toAccount.currency as CurrencyCode] ?? 2;
    const fromNextStr = fromNext.toDecimalPlaces(fromScale, Decimal.ROUND_HALF_UP).toFixed(fromScale);
    const toNextStr = toPrev.plus(creditDec).toDecimalPlaces(toScale, Decimal.ROUND_HALF_UP).toFixed(toScale);
    const occurredAt = input.occurredAt ? parseArgentinaInputDate(input.occurredAt) : new Date();
    const now = new Date();

    const { fromAccount: updatedFrom, toAccount: updatedTo } =
      await this.portfolioRepo.transferBetweenAccounts({
        workspaceId,
        fromAccount,
        toAccount,
        debitAmount: debitDec.toString(),
        creditAmount: creditDec.toString(),
        fromNextBalance: fromNextStr,
        toNextBalance: toNextStr,
        fromNote: input.note?.trim() || `Transferencia a ${toAccount.name}`,
        toNote: input.note?.trim() || `Transferencia desde ${fromAccount.name}`,
        occurredAt,
        now,
      });

    const [rates, cryptoPrices] = await Promise.all([
      this.fxProvider.getLatestRates(),
      this.cryptoPriceProvider.getUsdPrices(['BTC', 'ETH']),
    ]);
    const ctx = this.buildValuationContext(rates, canonicalType, cryptoPrices);

    return {
      fromAccount: this.mapAccount(updatedFrom, ctx, now),
      toAccount: this.mapAccount(updatedTo, ctx, now),
    };
  }

  public async getCopilotSummary(userId: string, workspaceId: string): Promise<CopilotSummaryDTO> {
    const membership = await this.requireAccess(userId, workspaceId);
    const canonicalType = membership.workspace.canonicalFxRateType;
    const isShared = membership.workspace.type === 'SHARED';

    const [rawAccounts, planRow, incomeEvents, rates, cryptoPrices] = await Promise.all([
      this.portfolioRepo.listAccounts(workspaceId, {
        onlyWorkspaceShared: isShared,
        ownerUserId: userId,
      }),
      this.portfolioRepo.getSavingsPlanForCopilot(workspaceId),
      this.portfolioRepo.getAllocatedCompanyReinvestments(workspaceId),
      this.fxProvider.getLatestRates(),
      this.cryptoPriceProvider.getUsdPrices(['BTC', 'ETH']),
    ]);

    const ctx = this.buildValuationContext(rates, canonicalType, cryptoPrices);
    const now = new Date();
    const accounts = rawAccounts.map((acc) => this.mapAccount(acc, ctx, now));

    const oficial = rates.find((r) => r.rateType === 'OFICIAL')?.sellRate ?? DEFAULT_FALLBACK_FX;
    const mep = rates.find((r) => r.rateType === 'MEP')?.sellRate ?? oficial;
    const cryptoFxStr = rates.find((r) => r.rateType === 'CRYPTO')?.sellRate ?? mep;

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
      if (acc.currency === 'USD' || acc.currency === 'USDT' || acc.currency === 'BTC' || acc.currency === 'ETH') {
        usdPortfolio = usdPortfolio.plus(acc.estimatedUsd);
      }
      if (acc.annualNominalRatePct) {
        const tna = new Decimal(acc.annualNominalRatePct);
        if (!highestTna || tna.gt(highestTna)) {
          highestTna = tna;
        }
      }
    }

    const stage: CopilotSummaryDTO['stage'] = planRow?.stage ?? 'ONBOARDING';
    let targetEmergencyArs = new Decimal(0);
    let suggestedNextStage: CopilotSummaryDTO['suggestedNextStage'] = null;

    if (planRow && planRow.rule) {
      const rule = AllocationRule.create(planRow.rule);
      const planCurrency = planRow.currency === 'USD' ? 'USD' : 'ARS';
      const domainPlan = SavingsPlan.reconstitute(planRow.id, {
        workspaceId,
        stage: planRow.stage,
        targetEmergencyMonths: planRow.targetEmergencyMonths,
        fixedExpensesReference: Money.from(planRow.fixedExpensesReference, planCurrency),
        rule,
      });

      const canonicalFxStr = ctx.canonicalFx.toFixed(6);
      const targetMoney = domainPlan.getTargetEmergencyAmount();
      targetEmergencyArs =
        planCurrency === 'USD'
          ? targetMoney.convert(canonicalFxStr, 'ARS', 'MULTIPLY').toDecimal()
          : targetMoney.toDecimal();

      const liquidInPlanCurrency =
        planCurrency === 'USD'
          ? Money.from(liquidArs.toFixed(2), 'ARS').convert(canonicalFxStr, 'USD', 'DIVIDE')
          : Money.from(liquidArs.toFixed(2), 'ARS');

      suggestedNextStage = domainPlan.suggestNextStage(
        liquidInPlanCurrency,
        Money.from(usdPortfolio.toFixed(2), 'USD'),
      );
    }

    const emergencyPct = targetEmergencyArs.gt(0)
      ? Decimal.min(100, liquidArs.dividedBy(targetEmergencyArs).times(100))
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0);

    let reinvestmentUsd = new Decimal(0);
    let reinvestmentArs = new Decimal(0);
    for (const ev of incomeEvents) {
      if (ev.companyReinvestmentUsd) {
        reinvestmentUsd = reinvestmentUsd.plus(ev.companyReinvestmentUsd);
      }
      if (ev.companyReinvestmentArs) {
        reinvestmentArs = reinvestmentArs.plus(ev.companyReinvestmentArs);
      }
    }

    const fxMonthlyChangePct = await this.computeFx30DayChangePct(canonicalType, ctx.canonicalFx, now);

    const alerts = evaluateCoverageAlerts({
      stage,
      liquidEmergencyArs: liquidArs.toFixed(2),
      targetEmergencyArs: targetEmergencyArs.toFixed(2),
      highestFciTnaPct: highestTna ? highestTna.toFixed(2) : null,
      fxMonthlyChangePct,
    });

    return {
      workspaceId,
      workspaceType: membership.workspace.type,
      stage,
      suggestedNextStage,
      canonicalFxRateType: canonicalType,
      totalPortfolioArs: totalArs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      totalPortfolioUsd: totalUsd.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      liquidEmergencyArs: liquidArs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      targetEmergencyArs: targetEmergencyArs.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      emergencyProgressPct: emergencyPct.toFixed(2),
      companyReinvestmentTotalUsd: reinvestmentUsd.toFixed(2),
      companyReinvestmentTotalArs: reinvestmentArs.toFixed(2),
      referenceFxOficial: new Decimal(oficial).toFixed(2),
      referenceFxMep: new Decimal(mep).toFixed(2),
      referenceFxCrypto: new Decimal(cryptoFxStr).toFixed(2),
      alerts,
    };
  }

  private async requireAccess(userId: string, workspaceId: string): Promise<PortfolioWorkspaceAccess> {
    const membership = await this.portfolioRepo.getWorkspaceAccess(userId, workspaceId);
    if (!membership) {
      const exists = await this.portfolioRepo.workspaceExists(workspaceId);
      if (!exists) {
        throw new NotFoundError('Workspace no encontrado', 'WORKSPACE_NOT_FOUND');
      }
      throw new ForbiddenError('No tenes acceso a este workspace', 'WORKSPACE_ACCESS_DENIED');
    }
    return membership;
  }

  private async requireAccessibleAccount(
    userId: string,
    workspaceId: string,
    accountId: string,
  ): Promise<FinancialAccountRecord> {
    const account = await this.portfolioRepo.findAccessibleAccount(userId, workspaceId, accountId);
    if (!account) {
      throw new NotFoundError('Cuenta no encontrada', 'ACCOUNT_NOT_FOUND');
    }
    return account;
  }

  private async computeFx30DayChangePct(
    rateType: CanonicalFxRateType,
    currentRate: Decimal,
    now: Date,
  ): Promise<string | null> {
    if (!currentRate.gt(0)) {
      return null;
    }

    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const pastRateStr = await this.portfolioRepo.findFxRateAtOrBefore(rateType, thirtyDaysAgo);
    if (!pastRateStr) {
      return null;
    }

    const pastDec = new Decimal(pastRateStr);
    if (!pastDec.gt(0)) {
      return null;
    }

    return currentRate
      .minus(pastDec)
      .dividedBy(pastDec)
      .times(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      .toFixed(2);
  }

  private buildValuationContext(
    rates: FxRateDTO[],
    canonicalType: CanonicalFxRateType,
    cryptoPrices: Record<SupportedCryptoSymbol, string>,
  ): ValuationContext {
    const fallback =
      rates.find((r) => r.rateType === 'MEP')?.sellRate ??
      rates.find((r) => r.rateType === 'OFICIAL')?.sellRate ??
      rates[0]?.sellRate ??
      DEFAULT_FALLBACK_FX;

    const canonicalStr = rates.find((r) => r.rateType === canonicalType)?.sellRate ?? fallback;
    const cryptoStr = rates.find((r) => r.rateType === 'CRYPTO')?.sellRate ?? canonicalStr;

    return {
      canonicalFx: new Decimal(canonicalStr),
      cryptoFx: new Decimal(cryptoStr),
      cryptoPrices,
    };
  }

  private mapMovement(row: AccountMovementRecord): AccountMovementDTO {
    return {
      id: row.id,
      accountId: row.accountId,
      counterpartyAccountId: row.counterpartyAccountId,
      kind: row.kind,
      amount: row.amount,
      balanceAfter: row.balanceAfter,
      note: row.note,
      occurredAt: row.occurredAt.toISOString(),
    };
  }

  private mapAccount(acc: FinancialAccountRecord, ctx: ValuationContext, now: Date): FinancialAccountDTO {
    const currency = (acc.currency as CurrencyCode) || 'ARS';
    const scale = CURRENCY_SCALES[currency] ?? 2;
    let estimated = new Decimal(acc.cachedBalance).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP);
    let accrued = new Decimal(0);
    let tnaPct: string | null = null;
    let anchor = estimated.toFixed(scale);

    if (acc.yieldProfile && (currency === 'ARS' || currency === 'USD' || currency === 'USDT')) {
      const fullRateStr = acc.yieldProfile.annualNominalRate;
      tnaPct = new Decimal(fullRateStr).toFixed(2);
      anchor = new Decimal(acc.yieldProfile.anchorBalance).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale);
      const proj = calculateAccruedDailyYield(
        Money.from(anchor, currency),
        fullRateStr,
        acc.yieldProfile.anchorDate,
        now,
      );
      estimated = proj.estimatedBalance.toDecimal();
      accrued = proj.accruedInterest.toDecimal();
    }

    let estimatedArs = new Decimal(0);
    let estimatedUsd = new Decimal(0);

    if (currency === 'ARS') {
      estimatedArs = estimated;
      estimatedUsd = ctx.canonicalFx.gt(0) ? estimated.dividedBy(ctx.canonicalFx) : new Decimal(0);
    } else if (currency === 'USD') {
      estimatedUsd = estimated;
      estimatedArs = estimated.times(ctx.canonicalFx);
    } else if (currency === 'USDT') {
      estimatedUsd = estimated;
      estimatedArs = estimated.times(ctx.cryptoFx);
    } else if (currency === 'BTC' || currency === 'ETH') {
      const unitUsd = new Decimal(ctx.cryptoPrices[currency] ?? '0');
      estimatedUsd = estimated.times(unitUsd);
      estimatedArs = estimatedUsd.times(ctx.cryptoFx);
    }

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
