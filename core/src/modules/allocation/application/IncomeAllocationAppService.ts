import Decimal from 'decimal.js';
import type {
  AddQuickExpenseInput,
  AllocationBreakdownDTO,
  ConfigureSavingsPlanInput,
  FreeSpendingStatusDTO,
  HourlyPoolProjectInput,
  IncomeEventDTO,
  IncomeSourceDTO,
  ReconcileFreeSpendingInput,
  RecordIncomeInput,
  SavingsPlanDTO,
  UpsertIncomeSourceInput,
} from '@ahorroapp/shared';
import type { Prisma } from '@prisma/client';
import type { AppPrismaClient } from '../../../infrastructure/prisma/client';
import type { IFxRateProvider } from '../../../infrastructure/fx/IFxRateProvider';
import { endOfArgentinaMonthUtc, startOfArgentinaMonthUtc, toArgentinaDateKey } from '../../../shared-kernel/Dates';
import { NotFoundError, ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';
import { assertWorkspaceAccess } from '../../identity/application/workspaceAccess';
import { AllocationRule } from '../domain/AllocationRule';
import { calculateFreeSpendingAllowances } from '../domain/FreeSpendingCalculator';
import { calculateHourlyPoolIncome } from '../domain/HourlyPoolCalculator';
import { SavingsPlan } from '../domain/SavingsPlan';

export class IncomeAllocationAppService {
  private readonly prisma: AppPrismaClient;
  private readonly fxProvider: IFxRateProvider;

  constructor(prisma: AppPrismaClient, fxProvider: IFxRateProvider) {
    this.prisma = prisma;
    this.fxProvider = fxProvider;
  }

  public async getSavingsPlan(userId: string, workspaceId: string): Promise<SavingsPlanDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const plan = await this.prisma.savingsPlan.findUnique({
      where: { workspaceId },
      include: {
        rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!plan) {
      throw new NotFoundError('Plan de ahorro no encontrado', 'SAVINGS_PLAN_NOT_FOUND');
    }

    return this.mapSavingsPlan(plan);
  }

  public async configureSavingsPlan(
    userId: string,
    workspaceId: string,
    input: ConfigureSavingsPlanInput,
  ): Promise<SavingsPlanDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const planRow = await this.prisma.savingsPlan.findUnique({
      where: { workspaceId },
      include: {
        rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!planRow) {
      throw new NotFoundError('Plan de ahorro no encontrado', 'SAVINGS_PLAN_NOT_FOUND');
    }

    const currency = input.currency ?? (planRow.currency === 'USD' ? 'USD' : 'ARS');
    const rule = AllocationRule.create({
      fixedPct: input.fixedPct,
      freeSpendingPct: input.freeSpendingPct,
      savingsPct: input.savingsPct,
      emergencyShareOfSavingsPct: input.emergencyShareOfSavingsPct ?? '100',
      usdShareOfSavingsPct: input.usdShareOfSavingsPct ?? '0',
    });

    const domainPlan = SavingsPlan.reconstitute(planRow.id, {
      workspaceId,
      stage: planRow.stage,
      targetEmergencyMonths: planRow.targetEmergencyMonths,
      fixedExpensesReference: Money.from(planRow.fixedExpensesReference.toFixed(2), currency),
      rule,
    });

    domainPlan.configure(
      Money.from(input.fixedExpensesReference, currency),
      input.targetEmergencyMonths,
      rule,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.allocationRule.updateMany({
        where: { savingsPlanId: planRow.id, isActive: true },
        data: { isActive: false },
      });

      await tx.allocationRule.create({
        data: {
          savingsPlanId: planRow.id,
          name: `Regla ${rule.fixedPct}/${rule.freeSpendingPct}/${rule.savingsPct}`,
          fixedPct: rule.fixedPct,
          freeSpendingPct: rule.freeSpendingPct,
          savingsPct: rule.savingsPct,
          emergencyShareOfSavingsPct: rule.emergencyShareOfSavingsPct,
          usdShareOfSavingsPct: rule.usdShareOfSavingsPct,
          isActive: true,
        },
      });

      return tx.savingsPlan.update({
        where: { id: planRow.id },
        data: {
          stage: domainPlan.stage,
          targetEmergencyMonths: domainPlan.targetEmergencyMonths,
          fixedExpensesReference: domainPlan.fixedExpensesReference.toFixed(),
          currency,
        },
        include: {
          rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
    });

    return this.mapSavingsPlan(updated);
  }

  public async listIncomeSources(userId: string, workspaceId: string): Promise<IncomeSourceDTO[]> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);
    const sources = await this.prisma.incomeSource.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
    return sources.map((s) => this.mapIncomeSource(s));
  }

  public async upsertIncomeSource(
    userId: string,
    workspaceId: string,
    input: UpsertIncomeSourceInput,
  ): Promise<IncomeSourceDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    if (input.kind === 'FIXED' && !input.fixedAmount) {
      throw new ValidationError('Una fuente fija requiere monto base', 'FIXED_AMOUNT_REQUIRED');
    }
    if (input.kind === 'HOURLY_POOL' && (!input.projects || input.projects.length === 0)) {
      throw new ValidationError('Una fuente HOURLY_POOL requiere al menos un proyecto', 'POOL_PROJECTS_REQUIRED');
    }

    const configJson = { projects: input.projects ?? [] } as unknown as Prisma.InputJsonValue;

    const baseData = {
      name: input.name,
      kind: input.kind,
      currency: input.currency ?? (input.kind === 'HOURLY_POOL' ? 'USD' : 'ARS'),
      fixedAmount: input.fixedAmount ?? null,
      configJson,
      salesCommissionPct: input.salesCommissionPct ?? '0',
      companyReinvestmentPct: input.companyReinvestmentPct ?? '0',
      expectedMinHours: input.expectedMinHours ?? null,
      expectedMaxHours: input.expectedMaxHours ?? null,
    };

    let row;
    if (input.id) {
      const existing = await this.prisma.incomeSource.findFirst({
        where: { id: input.id, workspaceId },
      });
      if (!existing) {
        throw new NotFoundError('Fuente de ingreso no encontrada', 'INCOME_SOURCE_NOT_FOUND');
      }
      row = await this.prisma.incomeSource.update({
        where: { id: input.id },
        data: baseData,
      });
    } else {
      row = await this.prisma.incomeSource.create({
        data: {
          workspaceId,
          ...baseData,
        },
      });
    }

    return this.mapIncomeSource(row);
  }

  public async listIncomeEvents(userId: string, workspaceId: string): Promise<IncomeEventDTO[]> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);
    const events = await this.prisma.incomeEvent.findMany({
      where: { workspaceId },
      include: { incomeSource: true },
      orderBy: { occurredAt: 'desc' },
      take: 50,
    });
    return events.map((ev) => this.mapIncomeEvent(ev));
  }

  public async recordAndAllocateIncome(
    userId: string,
    workspaceId: string,
    input: RecordIncomeInput,
  ): Promise<IncomeEventDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const source = await this.prisma.incomeSource.findFirst({
      where: { id: input.incomeSourceId, workspaceId },
    });
    if (!source) {
      throw new NotFoundError('Fuente de ingreso no encontrada', 'INCOME_SOURCE_NOT_FOUND');
    }

    const planRow = await this.prisma.savingsPlan.findUnique({
      where: { workspaceId },
      include: {
        rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!planRow || !planRow.rules[0]) {
      throw new NotFoundError('Regla de asignacion no configurada', 'ALLOCATION_RULE_NOT_FOUND');
    }

    const activeRule = planRow.rules[0];
    const rule = AllocationRule.create({
      fixedPct: activeRule.fixedPct.toFixed(2),
      freeSpendingPct: activeRule.freeSpendingPct.toFixed(2),
      savingsPct: activeRule.savingsPct.toFixed(2),
      emergencyShareOfSavingsPct: activeRule.emergencyShareOfSavingsPct.toFixed(2),
      usdShareOfSavingsPct: activeRule.usdShareOfSavingsPct.toFixed(2),
    });

    const fxRateUsed =
      input.fxRateOverride ??
      (await this.fxProvider.getReferenceRate(
        input.fxRateType === 'MANUAL' ? 'OFICIAL' : (input.fxRateType ?? 'OFICIAL'),
      ));

    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (Number.isNaN(occurredAt.getTime())) {
      throw new ValidationError('Fecha de ingreso invalida', 'INVALID_DATE');
    }
    const sourceCurrency = source.currency === 'USD' ? 'USD' : 'ARS';

    let hoursWorked: string | null = null;
    let grossUsd: string | null = null;
    let commissionUsd: string | null = null;
    let companyReinvestmentUsd: string | null = null;
    let companyReinvestmentArs: string | null = null;
    let netAmount: Money;
    let netArsEquivalent: Money;

    if (source.kind === 'HOURLY_POOL') {
      if (!input.hoursWorked) {
        throw new ValidationError('Debes indicar las horas trabajadas del periodo', 'HOURS_REQUIRED');
      }
      const savedConfig = source.configJson as { projects?: HourlyPoolProjectInput[] };
      const projects = input.projectsOverride ?? savedConfig.projects ?? [];
      const calc = calculateHourlyPoolIncome({
        projects,
        personalHoursWorked: input.hoursWorked,
        salesCommissionPct: source.salesCommissionPct.toFixed(2),
        companyReinvestmentPct: source.companyReinvestmentPct.toFixed(2),
        fxRateToArs: fxRateUsed,
      });

      hoursWorked = input.hoursWorked;
      grossUsd = calc.personalGrossUsd.toFixed();
      commissionUsd = calc.salesCommissionUsd.toFixed();
      companyReinvestmentUsd = calc.companyReinvestmentUsd.toFixed();
      companyReinvestmentArs = calc.companyReinvestmentArs.toFixed();
      netAmount = calc.netTakeHomeUsd;
      netArsEquivalent = calc.netTakeHomeArs;
    } else {
      const baseAmount = input.grossAmountOverride ?? source.fixedAmount?.toFixed(2);
      if (!baseAmount) {
        throw new ValidationError('Monto requerido para fuente fija', 'AMOUNT_REQUIRED');
      }
      netAmount = Money.from(baseAmount, sourceCurrency).round();
      netArsEquivalent =
        sourceCurrency === 'USD'
          ? netAmount.convert(fxRateUsed, 'ARS', 'MULTIPLY')
          : netAmount;
    }

    // Ejecutamos la distribucion en ARS (moneda operativa del presupuesto libre local)
    const dist = rule.distribute(netArsEquivalent);
    const allocation: AllocationBreakdownDTO = {
      fixedAmount: dist.fixed.toFixed(),
      freeSpendingAmount: dist.freeSpending.toFixed(),
      savingsAmount: dist.savings.toFixed(),
      emergencyBucketAmount: dist.emergencyBucket.toFixed(),
      usdBucketAmount: dist.usdBucket.toFixed(),
      currency: 'ARS',
    };

    const dateKey = toArgentinaDateKey(occurredAt);
    const [yearStr, monthStr] = dateKey.split('-');
    const year = Number.parseInt(yearStr ?? '2026', 10);
    const month = Number.parseInt(monthStr ?? '1', 10);
    const periodStartDate = new Date(Date.UTC(year, month - 1, 1));
    const periodEndDate = endOfArgentinaMonthUtc(year, month);

    const created = await this.prisma.$transaction(async (tx) => {
      const event = await tx.incomeEvent.create({
        data: {
          workspaceId,
          incomeSourceId: source.id,
          status: 'ALLOCATED',
          hoursWorked,
          grossUsd,
          commissionUsd,
          companyReinvestmentUsd,
          companyReinvestmentArs,
          netAmount: netAmount.toFixed(),
          currency: netAmount.currency,
          fxRateUsed,
          netArsEquivalent: netArsEquivalent.toFixed(),
          allocationJson: allocation as unknown as Prisma.InputJsonValue,
          notes: input.notes ?? null,
          occurredAt,
        },
        include: { incomeSource: true },
      });

      const existingBudget = await tx.freeSpendingBudget.findUnique({
        where: { workspaceId_periodStartDate: { workspaceId, periodStartDate } },
      });

      if (existingBudget) {
        const nextInitial = new Decimal(existingBudget.initialAmount.toFixed(2)).plus(
          allocation.freeSpendingAmount,
        );
        const nextRemaining = new Decimal(existingBudget.remainingAmount.toFixed(2)).plus(
          allocation.freeSpendingAmount,
        );
        await tx.freeSpendingBudget.update({
          where: { id: existingBudget.id },
          data: {
            initialAmount: nextInitial.toFixed(2),
            remainingAmount: nextRemaining.toFixed(2),
          },
        });
      } else {
        await tx.freeSpendingBudget.create({
          data: {
            workspaceId,
            periodStartDate,
            periodEndDate: new Date(Date.UTC(year, month, 0)),
            currency: 'ARS',
            initialAmount: allocation.freeSpendingAmount,
            remainingAmount: allocation.freeSpendingAmount,
          },
        });
      }

      // Guardamos referencia de startOfArgentinaMonthUtc para consistencia si se audita
      void startOfArgentinaMonthUtc(year, month);
      void periodEndDate;

      return event;
    });

    return this.mapIncomeEvent(created);
  }

  public async getFreeSpendingStatus(
    userId: string,
    workspaceId: string,
    asOf: Date = new Date(),
  ): Promise<FreeSpendingStatusDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);

    const { periodStartDate, periodEndDate } = this.getPeriodBounds(asOf);
    const budget = await this.prisma.freeSpendingBudget.findUnique({
      where: { workspaceId_periodStartDate: { workspaceId, periodStartDate } },
      include: {
        expenses: { orderBy: { occurredAt: 'desc' }, take: 20 },
      },
    });

    if (!budget) {
      const allowances = calculateFreeSpendingAllowances(Money.zero('ARS'), asOf);
      return {
        budgetId: null,
        periodStartDate: periodStartDate.toISOString().slice(0, 10),
        periodEndDate: periodEndDate.toISOString().slice(0, 10),
        currency: 'ARS',
        initialAmount: '0.00',
        remainingAmount: '0.00',
        dailyAllowance: allowances.dailyAllowance.toFixed(),
        weeklyAllowance: allowances.weeklyAllowance.toFixed(),
        daysRemainingInMonth: allowances.daysRemainingInMonth,
        recentExpenses: [],
      };
    }

    const remainingMoney = Money.from(budget.remainingAmount.toFixed(2), 'ARS');
    const allowances = calculateFreeSpendingAllowances(remainingMoney, asOf);

    return {
      budgetId: budget.id,
      periodStartDate: budget.periodStartDate.toISOString().slice(0, 10),
      periodEndDate: budget.periodEndDate.toISOString().slice(0, 10),
      currency: 'ARS',
      initialAmount: budget.initialAmount.toFixed(2),
      remainingAmount: remainingMoney.toFixed(),
      dailyAllowance: allowances.dailyAllowance.toFixed(),
      weeklyAllowance: allowances.weeklyAllowance.toFixed(),
      daysRemainingInMonth: allowances.daysRemainingInMonth,
      recentExpenses: budget.expenses.map((e) => ({
        id: e.id,
        amount: e.amount.toFixed(2),
        label: e.label,
        occurredAt: e.occurredAt.toISOString(),
      })),
    };
  }

  public async addQuickExpense(
    userId: string,
    workspaceId: string,
    input: AddQuickExpenseInput,
  ): Promise<FreeSpendingStatusDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);
    const now = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (Number.isNaN(now.getTime())) {
      throw new ValidationError('Fecha de gasto invalida', 'INVALID_DATE');
    }
    const { periodStartDate, periodEndDate } = this.getPeriodBounds(now);

    await this.prisma.$transaction(async (tx) => {
      let budget = await tx.freeSpendingBudget.findUnique({
        where: { workspaceId_periodStartDate: { workspaceId, periodStartDate } },
      });

      if (!budget) {
        budget = await tx.freeSpendingBudget.create({
          data: {
            workspaceId,
            periodStartDate,
            periodEndDate,
            currency: 'ARS',
            initialAmount: '0.00',
            remainingAmount: '0.00',
          },
        });
      }

      const nextRemaining = new Decimal(budget.remainingAmount.toFixed(2)).minus(input.amount);
      await tx.freeSpendingBudget.update({
        where: { id: budget.id },
        data: { remainingAmount: nextRemaining.toFixed(2) },
      });

      await tx.quickExpense.create({
        data: {
          freeSpendingBudgetId: budget.id,
          amount: input.amount,
          label: input.label?.trim() || 'Gasto rapido',
          occurredAt: now,
        },
      });
    });

    return this.getFreeSpendingStatus(userId, workspaceId, now);
  }

  public async reconcileFreeSpendingBalance(
    userId: string,
    workspaceId: string,
    input: ReconcileFreeSpendingInput,
  ): Promise<FreeSpendingStatusDTO> {
    await assertWorkspaceAccess(this.prisma, userId, workspaceId);
    const now = new Date();
    const { periodStartDate, periodEndDate } = this.getPeriodBounds(now);

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.freeSpendingBudget.findUnique({
        where: { workspaceId_periodStartDate: { workspaceId, periodStartDate } },
      });

      if (!existing) {
        await tx.freeSpendingBudget.create({
          data: {
            workspaceId,
            periodStartDate,
            periodEndDate,
            currency: 'ARS',
            initialAmount: input.actualRemainingAmount,
            remainingAmount: input.actualRemainingAmount,
          },
        });
        return;
      }

      const prev = new Decimal(existing.remainingAmount.toFixed(2));
      const actual = new Decimal(input.actualRemainingAmount);
      const diff = prev.minus(actual);

      await tx.freeSpendingBudget.update({
        where: { id: existing.id },
        data: { remainingAmount: actual.toFixed(2) },
      });

      if (!diff.isZero()) {
        await tx.quickExpense.create({
          data: {
            freeSpendingBudgetId: existing.id,
            amount: diff.toFixed(2),
            label: input.note?.trim() || 'Ajuste saldo semanal',
            occurredAt: now,
          },
        });
      }
    });

    return this.getFreeSpendingStatus(userId, workspaceId, now);
  }

  private getPeriodBounds(date: Date): { periodStartDate: Date; periodEndDate: Date } {
    const key = toArgentinaDateKey(date);
    const [yearStr, monthStr] = key.split('-');
    const year = Number.parseInt(yearStr ?? '2026', 10);
    const month = Number.parseInt(monthStr ?? '1', 10);
    return {
      periodStartDate: new Date(Date.UTC(year, month - 1, 1)),
      periodEndDate: new Date(Date.UTC(year, month, 0)),
    };
  }

  private mapSavingsPlan(plan: {
    id: string;
    workspaceId: string;
    stage: SavingsPlanDTO['stage'];
    targetEmergencyMonths: number;
    fixedExpensesReference: { toFixed: (d?: number) => string };
    currency: string;
    rules: Array<{
      fixedPct: { toFixed: (d?: number) => string };
      freeSpendingPct: { toFixed: (d?: number) => string };
      savingsPct: { toFixed: (d?: number) => string };
      emergencyShareOfSavingsPct: { toFixed: (d?: number) => string };
      usdShareOfSavingsPct: { toFixed: (d?: number) => string };
    }>;
  }): SavingsPlanDTO {
    const rule = plan.rules[0];
    const target = new Decimal(plan.fixedExpensesReference.toFixed(2))
      .times(plan.targetEmergencyMonths)
      .toFixed(2);
    return {
      id: plan.id,
      workspaceId: plan.workspaceId,
      stage: plan.stage,
      targetEmergencyMonths: plan.targetEmergencyMonths,
      fixedExpensesReference: plan.fixedExpensesReference.toFixed(2),
      targetEmergencyAmount: target,
      currency: plan.currency === 'USD' ? 'USD' : 'ARS',
      rule: {
        fixedPct: rule?.fixedPct.toFixed(2) ?? '20.00',
        freeSpendingPct: rule?.freeSpendingPct.toFixed(2) ?? '15.00',
        savingsPct: rule?.savingsPct.toFixed(2) ?? '65.00',
        emergencyShareOfSavingsPct: rule?.emergencyShareOfSavingsPct.toFixed(2) ?? '100.00',
        usdShareOfSavingsPct: rule?.usdShareOfSavingsPct.toFixed(2) ?? '0.00',
      },
    };
  }

  private mapIncomeSource(row: {
    id: string;
    workspaceId: string;
    name: string;
    kind: 'FIXED' | 'HOURLY_POOL';
    currency: string;
    fixedAmount: { toFixed: (d?: number) => string } | null;
    configJson: unknown;
    salesCommissionPct: { toFixed: (d?: number) => string };
    companyReinvestmentPct: { toFixed: (d?: number) => string };
    expectedMinHours: { toFixed: (d?: number) => string } | null;
    expectedMaxHours: { toFixed: (d?: number) => string } | null;
  }): IncomeSourceDTO {
    const cfg = (row.configJson ?? {}) as { projects?: HourlyPoolProjectInput[] };
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      name: row.name,
      kind: row.kind,
      currency: row.currency === 'USD' ? 'USD' : 'ARS',
      fixedAmount: row.fixedAmount ? row.fixedAmount.toFixed(2) : null,
      projects: cfg.projects ?? [],
      salesCommissionPct: row.salesCommissionPct.toFixed(2),
      companyReinvestmentPct: row.companyReinvestmentPct.toFixed(2),
      expectedMinHours: row.expectedMinHours ? row.expectedMinHours.toFixed(2) : null,
      expectedMaxHours: row.expectedMaxHours ? row.expectedMaxHours.toFixed(2) : null,
    };
  }

  private mapIncomeEvent(row: {
    id: string;
    workspaceId: string;
    incomeSourceId: string;
    incomeSource: { name: string };
    status: IncomeEventDTO['status'];
    hoursWorked: { toFixed: (d?: number) => string } | null;
    grossUsd: { toFixed: (d?: number) => string } | null;
    commissionUsd: { toFixed: (d?: number) => string } | null;
    companyReinvestmentUsd: { toFixed: (d?: number) => string } | null;
    companyReinvestmentArs: { toFixed: (d?: number) => string } | null;
    netAmount: { toFixed: (d?: number) => string };
    currency: string;
    fxRateUsed: { toFixed: (d?: number) => string };
    netArsEquivalent: { toFixed: (d?: number) => string };
    allocationJson: unknown;
    occurredAt: Date;
    notes: string | null;
  }): IncomeEventDTO {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      incomeSourceId: row.incomeSourceId,
      incomeSourceName: row.incomeSource.name,
      status: row.status,
      hoursWorked: row.hoursWorked ? row.hoursWorked.toFixed(2) : null,
      grossUsd: row.grossUsd ? row.grossUsd.toFixed(2) : null,
      commissionUsd: row.commissionUsd ? row.commissionUsd.toFixed(2) : null,
      companyReinvestmentUsd: row.companyReinvestmentUsd ? row.companyReinvestmentUsd.toFixed(2) : null,
      companyReinvestmentArs: row.companyReinvestmentArs ? row.companyReinvestmentArs.toFixed(2) : null,
      netAmount: row.netAmount.toFixed(2),
      currency: row.currency === 'USD' ? 'USD' : 'ARS',
      fxRateUsed: row.fxRateUsed.toFixed(2),
      netArsEquivalent: row.netArsEquivalent.toFixed(2),
      allocation: row.allocationJson as AllocationBreakdownDTO,
      occurredAt: row.occurredAt.toISOString(),
      notes: row.notes,
    };
  }
}
