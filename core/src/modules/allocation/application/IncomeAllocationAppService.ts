import {
  AddQuickExpenseSchema,
  ConfigureSavingsPlanSchema,
  ConfirmSavingsStageSchema,
  ReconcileFreeSpendingSchema,
  RecordIncomeSchema,
  UpsertIncomeSourceSchema,
  type AddQuickExpenseInput,
  type AllocationBreakdownDTO,
  type ConfigureSavingsPlanInput,
  type ConfirmSavingsStageInput,
  type FreeSpendingStatusDTO,
  type IncomeEventDTO,
  type IncomeSourceDTO,
  type ReconcileFreeSpendingInput,
  type RecordIncomeInput,
  type SavingsPlanDTO,
  type UpsertIncomeSourceInput,
} from '@ahorroapp/shared';
import Decimal from 'decimal.js';
import type { IFxRateProvider } from '../../../infrastructure/fx/IFxRateProvider';
import { parseArgentinaInputDate, toArgentinaDateKey } from '../../../shared-kernel/Dates';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';
import { validateInput } from '../../../shared-kernel/validateInput';
import { AllocationRule } from '../domain/AllocationRule';
import { calculateFreeSpendingAllowances } from '../domain/FreeSpendingCalculator';
import { calculateHourlyPoolIncome } from '../domain/HourlyPoolCalculator';
import type {
  IAllocationRepository,
  IncomeEventRecord,
  IncomeSourceRecord,
  SavingsPlanRecord,
  WorkspaceAccessRecord,
} from '../domain/IAllocationRepository';
import { SavingsPlan } from '../domain/SavingsPlan';

export class IncomeAllocationAppService {
  private readonly allocationRepo: IAllocationRepository;
  private readonly fxProvider: IFxRateProvider;

  constructor(allocationRepo: IAllocationRepository, fxProvider: IFxRateProvider) {
    this.allocationRepo = allocationRepo;
    this.fxProvider = fxProvider;
  }

  public async getSavingsPlan(userId: string, workspaceId: string): Promise<SavingsPlanDTO> {
    await this.requireAccess(userId, workspaceId);
    const plan = await this.allocationRepo.getSavingsPlan(workspaceId);
    if (!plan) {
      throw new NotFoundError('Plan de ahorro no encontrado', 'SAVINGS_PLAN_NOT_FOUND');
    }
    return this.mapSavingsPlan(plan);
  }

  public async configureSavingsPlan(
    userId: string,
    workspaceId: string,
    rawInput: ConfigureSavingsPlanInput,
  ): Promise<SavingsPlanDTO> {
    const input = validateInput(ConfigureSavingsPlanSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    if (membership.workspace.type === 'SHARED' && membership.role !== 'OWNER') {
      throw new ForbiddenError(
        'Solo el owner del workspace compartido puede modificar el plan de ahorro',
        'NOT_WORKSPACE_OWNER',
      );
    }

    const planRow = await this.allocationRepo.getSavingsPlan(workspaceId);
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
      fixedExpensesReference: Money.from(planRow.fixedExpensesReference, currency),
      rule,
    });

    domainPlan.configure(
      Money.from(input.fixedExpensesReference, currency),
      input.targetEmergencyMonths,
      rule,
    );

    const updated = await this.allocationRepo.saveConfiguredSavingsPlan({
      planId: planRow.id,
      stage: domainPlan.stage,
      targetEmergencyMonths: domainPlan.targetEmergencyMonths,
      fixedExpensesReference: domainPlan.fixedExpensesReference.toFixed(),
      currency,
      ruleName: `Regla ${rule.fixedPct}/${rule.freeSpendingPct}/${rule.savingsPct}`,
      rule: {
        fixedPct: rule.fixedPct,
        freeSpendingPct: rule.freeSpendingPct,
        savingsPct: rule.savingsPct,
        emergencyShareOfSavingsPct: rule.emergencyShareOfSavingsPct,
        usdShareOfSavingsPct: rule.usdShareOfSavingsPct,
      },
    });

    return this.mapSavingsPlan(updated);
  }

  public async confirmSavingsPlanStage(
    userId: string,
    workspaceId: string,
    rawInput: ConfirmSavingsStageInput,
  ): Promise<SavingsPlanDTO> {
    const input = validateInput(ConfirmSavingsStageSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    if (membership.workspace.type === 'SHARED' && membership.role !== 'OWNER') {
      throw new ForbiddenError(
        'Solo el owner del workspace compartido puede cambiar la etapa del plan',
        'NOT_WORKSPACE_OWNER',
      );
    }

    const planRow = await this.allocationRepo.getSavingsPlan(workspaceId);
    if (!planRow || !planRow.rules[0]) {
      throw new NotFoundError('Plan de ahorro no encontrado', 'SAVINGS_PLAN_NOT_FOUND');
    }

    const currency = planRow.currency === 'USD' ? 'USD' : 'ARS';
    const rule = AllocationRule.create(planRow.rules[0]);

    const domainPlan = SavingsPlan.reconstitute(planRow.id, {
      workspaceId,
      stage: planRow.stage,
      targetEmergencyMonths: planRow.targetEmergencyMonths,
      fixedExpensesReference: Money.from(planRow.fixedExpensesReference, currency),
      rule,
    });

    domainPlan.confirmStageTransition(input.targetStage);
    const updated = await this.allocationRepo.updateSavingsPlanStage(planRow.id, domainPlan.stage);
    return this.mapSavingsPlan(updated);
  }

  public async listIncomeSources(userId: string, workspaceId: string): Promise<IncomeSourceDTO[]> {
    await this.requireAccess(userId, workspaceId);
    const rows = await this.allocationRepo.listIncomeSources(workspaceId);
    return rows.map((r) => this.mapIncomeSource(r));
  }

  public async upsertIncomeSource(
    userId: string,
    workspaceId: string,
    rawInput: UpsertIncomeSourceInput,
  ): Promise<IncomeSourceDTO> {
    const input = validateInput(UpsertIncomeSourceSchema, rawInput);
    await this.requireAccess(userId, workspaceId);

    if (input.kind === 'HOURLY_POOL' && (!input.projects || input.projects.length === 0)) {
      throw new ValidationError(
        'Una fuente HOURLY_POOL requiere al menos un proyecto en la grilla',
        'EMPTY_PROJECT_POOL',
      );
    }
    if (input.kind === 'FIXED' && !input.fixedAmount) {
      throw new ValidationError('Una fuente FIXED requiere un monto fijo', 'FIXED_AMOUNT_REQUIRED');
    }

    const source = await this.allocationRepo.upsertIncomeSource({
      id: input.id,
      workspaceId,
      name: input.name,
      kind: input.kind,
      currency: input.currency ?? 'USD',
      fixedAmount: input.fixedAmount ?? null,
      projects: input.projects ?? [],
      salesCommissionPct: input.salesCommissionPct ?? '0',
      companyReinvestmentPct: input.companyReinvestmentPct ?? '0',
      expectedMinHours: input.expectedMinHours ?? null,
      expectedMaxHours: input.expectedMaxHours ?? null,
    });

    if (!source) {
      throw new NotFoundError('Fuente de ingreso no encontrada en este workspace', 'INCOME_SOURCE_NOT_FOUND');
    }

    return this.mapIncomeSource(source);
  }

  public async listIncomeEvents(userId: string, workspaceId: string): Promise<IncomeEventDTO[]> {
    await this.requireAccess(userId, workspaceId);
    const rows = await this.allocationRepo.listIncomeEvents(workspaceId);
    return rows.map((r) => this.mapIncomeEvent(r));
  }

  public async recordAndAllocateIncome(
    userId: string,
    workspaceId: string,
    rawInput: RecordIncomeInput,
  ): Promise<IncomeEventDTO> {
    const input = validateInput(RecordIncomeSchema, rawInput);
    await this.requireAccess(userId, workspaceId);

    const source = await this.allocationRepo.findIncomeSource(workspaceId, input.incomeSourceId);
    if (!source) {
      throw new NotFoundError('Fuente de ingreso no encontrada', 'INCOME_SOURCE_NOT_FOUND');
    }

    const planRow = await this.allocationRepo.getSavingsPlan(workspaceId);
    if (!planRow || !planRow.rules[0]) {
      throw new NotFoundError('Regla de asignacion no configurada', 'ALLOCATION_RULE_NOT_FOUND');
    }

    const rule = AllocationRule.create(planRow.rules[0]);

    const fxRateUsed =
      input.fxRateOverride ??
      (await this.fxProvider.getReferenceRate(
        input.fxRateType === 'MANUAL' ? 'OFICIAL' : (input.fxRateType ?? 'OFICIAL'),
      ));

    const occurredAt = input.occurredAt ? parseArgentinaInputDate(input.occurredAt) : new Date();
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
      const projects = input.projectsOverride ?? source.projects;
      const calc = calculateHourlyPoolIncome({
        projects,
        personalHoursWorked: input.hoursWorked,
        salesCommissionPct: source.salesCommissionPct,
        companyReinvestmentPct: source.companyReinvestmentPct,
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
      const baseAmount = input.grossAmountOverride ?? source.fixedAmount;
      if (!baseAmount) {
        throw new ValidationError('Monto requerido para fuente fija', 'AMOUNT_REQUIRED');
      }
      netAmount = Money.from(baseAmount, sourceCurrency).round();
      netArsEquivalent =
        sourceCurrency === 'USD'
          ? netAmount.convert(fxRateUsed, 'ARS', 'MULTIPLY')
          : netAmount;
    }

    const planCurrency = planRow.currency === 'USD' ? 'USD' : 'ARS';
    const allocationBaseMoney =
      planCurrency === 'USD'
        ? netArsEquivalent.convert(fxRateUsed, 'USD', 'DIVIDE')
        : netArsEquivalent;

    const dist = rule.distribute(allocationBaseMoney);
    const allocation: AllocationBreakdownDTO = {
      fixedAmount: dist.fixed.toFixed(),
      freeSpendingAmount: dist.freeSpending.toFixed(),
      savingsAmount: dist.savings.toFixed(),
      emergencyBucketAmount: dist.emergencyBucket.toFixed(),
      usdBucketAmount: dist.usdBucket.toFixed(),
      currency: planCurrency,
    };

    const { periodStartDate, periodEndDate } = this.getPeriodBounds(occurredAt);
    const created = await this.allocationRepo.recordIncomeAndCreditBudget({
      workspaceId,
      incomeSourceId: source.id,
      hoursWorked,
      grossUsd,
      commissionUsd,
      companyReinvestmentUsd,
      companyReinvestmentArs,
      netAmount: netAmount.toFixed(),
      currency: netAmount.currency === 'USD' ? 'USD' : 'ARS',
      fxRateUsed,
      netArsEquivalent: netArsEquivalent.toFixed(),
      allocationJson: allocation,
      notes: input.notes ?? null,
      occurredAt,
      periodStartDate,
      periodEndDate,
      budgetCurrency: planCurrency,
      freeSpendingAmount: allocation.freeSpendingAmount,
    });

    return this.mapIncomeEvent(created);
  }

  public async getFreeSpendingStatus(
    userId: string,
    workspaceId: string,
    asOf: Date = new Date(),
  ): Promise<FreeSpendingStatusDTO> {
    const membership = await this.requireAccess(userId, workspaceId);
    const { periodStartDate, periodEndDate } = this.getPeriodBounds(asOf);
    const budget = await this.allocationRepo.getFreeSpendingBudget(workspaceId, periodStartDate);

    if (!budget) {
      const defaultCurrency = membership.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS';
      const allowances = calculateFreeSpendingAllowances(Money.zero(defaultCurrency), asOf);
      return {
        budgetId: null,
        periodStartDate: periodStartDate.toISOString().slice(0, 10),
        periodEndDate: periodEndDate.toISOString().slice(0, 10),
        currency: defaultCurrency,
        initialAmount: '0.00',
        remainingAmount: '0.00',
        dailyAllowance: allowances.dailyAllowance.toFixed(),
        weeklyAllowance: allowances.weeklyAllowance.toFixed(),
        daysRemainingInMonth: allowances.daysRemainingInMonth,
        recentExpenses: [],
      };
    }

    const budgetCurrency = budget.currency === 'USD' ? 'USD' : 'ARS';
    const remainingMoney = Money.from(budget.remainingAmount, budgetCurrency);
    const allowances = calculateFreeSpendingAllowances(remainingMoney, asOf);

    return {
      budgetId: budget.id,
      periodStartDate: budget.periodStartDate.toISOString().slice(0, 10),
      periodEndDate: budget.periodEndDate.toISOString().slice(0, 10),
      currency: budgetCurrency,
      initialAmount: budget.initialAmount,
      remainingAmount: remainingMoney.toFixed(),
      dailyAllowance: allowances.dailyAllowance.toFixed(),
      weeklyAllowance: allowances.weeklyAllowance.toFixed(),
      daysRemainingInMonth: allowances.daysRemainingInMonth,
      recentExpenses: budget.expenses.map((e) => ({
        id: e.id,
        amount: e.amount,
        label: e.label,
        occurredAt: e.occurredAt.toISOString(),
      })),
    };
  }

  public async addQuickExpense(
    userId: string,
    workspaceId: string,
    rawInput: AddQuickExpenseInput,
  ): Promise<FreeSpendingStatusDTO> {
    const input = validateInput(AddQuickExpenseSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    const defaultCurrency = membership.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS';
    const now = input.occurredAt ? parseArgentinaInputDate(input.occurredAt) : new Date();
    const { periodStartDate, periodEndDate } = this.getPeriodBounds(now);

    await this.allocationRepo.addQuickExpense({
      workspaceId,
      periodStartDate,
      periodEndDate,
      defaultCurrency,
      amount: input.amount,
      label: input.label?.trim() || 'Gasto rapido',
      occurredAt: now,
    });

    return this.getFreeSpendingStatus(userId, workspaceId, now);
  }

  public async reconcileFreeSpendingBalance(
    userId: string,
    workspaceId: string,
    rawInput: ReconcileFreeSpendingInput,
  ): Promise<FreeSpendingStatusDTO> {
    const input = validateInput(ReconcileFreeSpendingSchema, rawInput);
    const membership = await this.requireAccess(userId, workspaceId);
    const defaultCurrency = membership.workspace.baseCurrency === 'USD' ? 'USD' : 'ARS';
    const now = new Date();
    const { periodStartDate, periodEndDate } = this.getPeriodBounds(now);

    await this.allocationRepo.reconcileFreeSpendingBudget({
      workspaceId,
      periodStartDate,
      periodEndDate,
      defaultCurrency,
      actualRemainingAmount: input.actualRemainingAmount,
      note: input.note?.trim() || 'Ajuste saldo semanal',
      now,
    });

    return this.getFreeSpendingStatus(userId, workspaceId, now);
  }

  private async requireAccess(userId: string, workspaceId: string): Promise<WorkspaceAccessRecord> {
    const membership = await this.allocationRepo.getWorkspaceAccess(userId, workspaceId);
    if (!membership) {
      const exists = await this.allocationRepo.workspaceExists(workspaceId);
      if (!exists) {
        throw new NotFoundError('Workspace no encontrado', 'WORKSPACE_NOT_FOUND');
      }
      throw new ForbiddenError('No tenes acceso a este workspace', 'WORKSPACE_ACCESS_DENIED');
    }
    return membership;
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

  private mapSavingsPlan(plan: SavingsPlanRecord): SavingsPlanDTO {
    const rule = plan.rules[0];
    const target = new Decimal(plan.fixedExpensesReference).times(plan.targetEmergencyMonths).toFixed(2);
    return {
      id: plan.id,
      workspaceId: plan.workspaceId,
      stage: plan.stage,
      targetEmergencyMonths: plan.targetEmergencyMonths,
      fixedExpensesReference: plan.fixedExpensesReference,
      targetEmergencyAmount: target,
      currency: plan.currency === 'USD' ? 'USD' : 'ARS',
      rule: {
        fixedPct: rule?.fixedPct ?? '20.00',
        freeSpendingPct: rule?.freeSpendingPct ?? '15.00',
        savingsPct: rule?.savingsPct ?? '65.00',
        emergencyShareOfSavingsPct: rule?.emergencyShareOfSavingsPct ?? '100.00',
        usdShareOfSavingsPct: rule?.usdShareOfSavingsPct ?? '0.00',
      },
    };
  }

  private mapIncomeSource(row: IncomeSourceRecord): IncomeSourceDTO {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      name: row.name,
      kind: row.kind,
      currency: row.currency === 'USD' ? 'USD' : 'ARS',
      fixedAmount: row.fixedAmount,
      projects: row.projects,
      salesCommissionPct: row.salesCommissionPct,
      companyReinvestmentPct: row.companyReinvestmentPct,
      expectedMinHours: row.expectedMinHours,
      expectedMaxHours: row.expectedMaxHours,
    };
  }

  private mapIncomeEvent(row: IncomeEventRecord): IncomeEventDTO {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      incomeSourceId: row.incomeSourceId,
      incomeSourceName: row.incomeSourceName,
      status: row.status,
      hoursWorked: row.hoursWorked,
      grossUsd: row.grossUsd,
      commissionUsd: row.commissionUsd,
      companyReinvestmentUsd: row.companyReinvestmentUsd,
      companyReinvestmentArs: row.companyReinvestmentArs,
      netAmount: row.netAmount,
      currency: row.currency === 'USD' ? 'USD' : 'ARS',
      fxRateUsed: row.fxRateUsed,
      netArsEquivalent: row.netArsEquivalent,
      allocation: row.allocationJson as AllocationBreakdownDTO,
      occurredAt: row.occurredAt.toISOString(),
      notes: row.notes,
    };
  }
}
