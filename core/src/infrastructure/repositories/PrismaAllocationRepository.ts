import Decimal from 'decimal.js';
import type { Prisma } from '@prisma/client';
import type { AppPrismaClient } from '../prisma/client';
import type { HourlyPoolProjectSpec } from '../../modules/allocation/domain/HourlyPoolCalculator';
import type {
  FreeSpendingBudgetRecord,
  IAllocationRepository,
  IncomeEventRecord,
  IncomeSourceRecord,
  SavingsPlanRecord,
  WorkspaceAccessRecord,
} from '../../modules/allocation/domain/IAllocationRepository';
import type { SavingsStageType } from '../../modules/allocation/domain/SavingsPlan';

export class PrismaAllocationRepository implements IAllocationRepository {
  private readonly prisma: AppPrismaClient;

  constructor(prisma: AppPrismaClient) {
    this.prisma = prisma;
  }

  public async getWorkspaceAccess(userId: string, workspaceId: string): Promise<WorkspaceAccessRecord | null> {
    const m = await this.prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      include: { workspace: true },
    });
    if (!m) return null;
    return {
      role: m.role,
      workspace: {
        id: m.workspace.id,
        type: m.workspace.type,
        baseCurrency: m.workspace.baseCurrency,
      },
    };
  }

  public async workspaceExists(workspaceId: string): Promise<boolean> {
    const found = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true },
    });
    return Boolean(found);
  }

  public async getSavingsPlan(workspaceId: string): Promise<SavingsPlanRecord | null> {
    const plan = await this.prisma.savingsPlan.findUnique({
      where: { workspaceId },
      include: {
        rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    return plan ? this.mapPlan(plan) : null;
  }

  public async saveConfiguredSavingsPlan(params: {
    planId: string;
    stage: SavingsStageType;
    targetEmergencyMonths: number;
    fixedExpensesReference: string;
    currency: 'ARS' | 'USD';
    ruleName: string;
    rule: {
      fixedPct: string;
      freeSpendingPct: string;
      savingsPct: string;
      emergencyShareOfSavingsPct: string;
      usdShareOfSavingsPct: string;
    };
  }): Promise<SavingsPlanRecord> {
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.allocationRule.updateMany({
        where: { savingsPlanId: params.planId, isActive: true },
        data: { isActive: false },
      });

      await tx.allocationRule.create({
        data: {
          savingsPlanId: params.planId,
          name: params.ruleName,
          fixedPct: params.rule.fixedPct,
          freeSpendingPct: params.rule.freeSpendingPct,
          savingsPct: params.rule.savingsPct,
          emergencyShareOfSavingsPct: params.rule.emergencyShareOfSavingsPct,
          usdShareOfSavingsPct: params.rule.usdShareOfSavingsPct,
          isActive: true,
        },
      });

      return tx.savingsPlan.update({
        where: { id: params.planId },
        data: {
          stage: params.stage,
          targetEmergencyMonths: params.targetEmergencyMonths,
          fixedExpensesReference: params.fixedExpensesReference,
          currency: params.currency,
        },
        include: {
          rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
    });

    return this.mapPlan(updated);
  }

  public async updateSavingsPlanStage(planId: string, stage: SavingsStageType): Promise<SavingsPlanRecord> {
    const updated = await this.prisma.savingsPlan.update({
      where: { id: planId },
      data: { stage },
      include: {
        rules: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    return this.mapPlan(updated);
  }

  public async listIncomeSources(workspaceId: string): Promise<IncomeSourceRecord[]> {
    const rows = await this.prisma.incomeSource.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.mapSource(r));
  }

  public async findIncomeSource(workspaceId: string, sourceId: string): Promise<IncomeSourceRecord | null> {
    const row = await this.prisma.incomeSource.findFirst({
      where: { id: sourceId, workspaceId },
    });
    return row ? this.mapSource(row) : null;
  }

  public async upsertIncomeSource(params: {
    id?: string;
    workspaceId: string;
    name: string;
    kind: 'FIXED' | 'HOURLY_POOL';
    currency: 'ARS' | 'USD';
    fixedAmount: string | null;
    projects: HourlyPoolProjectSpec[];
    salesCommissionPct: string;
    companyReinvestmentPct: string;
    expectedMinHours: string | null;
    expectedMaxHours: string | null;
  }): Promise<IncomeSourceRecord | null> {
    const dataPayload = {
      name: params.name,
      kind: params.kind,
      currency: params.currency,
      fixedAmount: params.fixedAmount,
      configJson: { projects: params.projects } as unknown as Prisma.InputJsonValue,
      salesCommissionPct: params.salesCommissionPct,
      companyReinvestmentPct: params.companyReinvestmentPct,
      expectedMinHours: params.expectedMinHours,
      expectedMaxHours: params.expectedMaxHours,
    };

    if (params.id) {
      const existing = await this.prisma.incomeSource.findFirst({
        where: { id: params.id, workspaceId: params.workspaceId },
        select: { id: true },
      });
      if (!existing) {
        return null;
      }
      const updated = await this.prisma.incomeSource.update({
        where: { id: existing.id },
        data: dataPayload,
      });
      return this.mapSource(updated);
    }

    const created = await this.prisma.incomeSource.create({
      data: {
        workspaceId: params.workspaceId,
        ...dataPayload,
      },
    });
    return this.mapSource(created);
  }

  public async listIncomeEvents(workspaceId: string): Promise<IncomeEventRecord[]> {
    const rows = await this.prisma.incomeEvent.findMany({
      where: { workspaceId },
      include: { incomeSource: { select: { name: true } } },
      orderBy: { occurredAt: 'desc' },
      take: 30,
    });
    return rows.map((r) => this.mapEvent(r));
  }

  public async recordIncomeAndCreditBudget(params: {
    workspaceId: string;
    incomeSourceId: string;
    hoursWorked: string | null;
    grossUsd: string | null;
    commissionUsd: string | null;
    companyReinvestmentUsd: string | null;
    companyReinvestmentArs: string | null;
    netAmount: string;
    currency: 'ARS' | 'USD';
    fxRateUsed: string;
    netArsEquivalent: string;
    allocationJson: unknown;
    notes: string | null;
    occurredAt: Date;
    periodStartDate: Date;
    periodEndDate: Date;
    budgetCurrency: 'ARS' | 'USD';
    freeSpendingAmount: string;
  }): Promise<IncomeEventRecord> {
    const created = await this.prisma.$transaction(async (tx) => {
      const event = await tx.incomeEvent.create({
        data: {
          workspaceId: params.workspaceId,
          incomeSourceId: params.incomeSourceId,
          status: 'ALLOCATED',
          hoursWorked: params.hoursWorked,
          grossUsd: params.grossUsd,
          commissionUsd: params.commissionUsd,
          companyReinvestmentUsd: params.companyReinvestmentUsd,
          companyReinvestmentArs: params.companyReinvestmentArs,
          netAmount: params.netAmount,
          currency: params.currency,
          fxRateUsed: params.fxRateUsed,
          netArsEquivalent: params.netArsEquivalent,
          allocationJson: params.allocationJson as Prisma.InputJsonValue,
          notes: params.notes,
          occurredAt: params.occurredAt,
        },
        include: { incomeSource: { select: { name: true } } },
      });

      const existingBudget = await tx.freeSpendingBudget.findUnique({
        where: {
          workspaceId_periodStartDate: {
            workspaceId: params.workspaceId,
            periodStartDate: params.periodStartDate,
          },
        },
      });

      if (existingBudget) {
        const nextInitial = new Decimal(existingBudget.initialAmount.toFixed(2)).plus(
          params.freeSpendingAmount,
        );
        const nextRemaining = new Decimal(existingBudget.remainingAmount.toFixed(2)).plus(
          params.freeSpendingAmount,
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
            workspaceId: params.workspaceId,
            periodStartDate: params.periodStartDate,
            periodEndDate: params.periodEndDate,
            currency: params.budgetCurrency,
            initialAmount: params.freeSpendingAmount,
            remainingAmount: params.freeSpendingAmount,
          },
        });
      }

      return event;
    });

    return this.mapEvent(created);
  }

  public async getFreeSpendingBudget(
    workspaceId: string,
    periodStartDate: Date,
  ): Promise<FreeSpendingBudgetRecord | null> {
    const budget = await this.prisma.freeSpendingBudget.findUnique({
      where: { workspaceId_periodStartDate: { workspaceId, periodStartDate } },
      include: {
        expenses: { orderBy: { occurredAt: 'desc' }, take: 20 },
      },
    });
    if (!budget) return null;
    return {
      id: budget.id,
      periodStartDate: budget.periodStartDate,
      periodEndDate: budget.periodEndDate,
      currency: budget.currency,
      initialAmount: budget.initialAmount.toFixed(2),
      remainingAmount: budget.remainingAmount.toFixed(2),
      expenses: budget.expenses.map((e) => ({
        id: e.id,
        amount: e.amount.toFixed(2),
        label: e.label,
        occurredAt: e.occurredAt,
      })),
    };
  }

  public async addQuickExpense(params: {
    workspaceId: string;
    periodStartDate: Date;
    periodEndDate: Date;
    defaultCurrency: 'ARS' | 'USD';
    amount: string;
    label: string;
    occurredAt: Date;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      let budget = await tx.freeSpendingBudget.findUnique({
        where: {
          workspaceId_periodStartDate: {
            workspaceId: params.workspaceId,
            periodStartDate: params.periodStartDate,
          },
        },
      });

      if (!budget) {
        budget = await tx.freeSpendingBudget.create({
          data: {
            workspaceId: params.workspaceId,
            periodStartDate: params.periodStartDate,
            periodEndDate: params.periodEndDate,
            currency: params.defaultCurrency,
            initialAmount: '0.00',
            remainingAmount: '0.00',
          },
        });
      }

      const nextRemaining = new Decimal(budget.remainingAmount.toFixed(2)).minus(params.amount);
      await tx.freeSpendingBudget.update({
        where: { id: budget.id },
        data: { remainingAmount: nextRemaining.toFixed(2) },
      });

      await tx.quickExpense.create({
        data: {
          freeSpendingBudgetId: budget.id,
          amount: params.amount,
          label: params.label,
          occurredAt: params.occurredAt,
        },
      });
    });
  }

  public async reconcileFreeSpendingBudget(params: {
    workspaceId: string;
    periodStartDate: Date;
    periodEndDate: Date;
    defaultCurrency: 'ARS' | 'USD';
    actualRemainingAmount: string;
    note: string;
    now: Date;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.freeSpendingBudget.findUnique({
        where: {
          workspaceId_periodStartDate: {
            workspaceId: params.workspaceId,
            periodStartDate: params.periodStartDate,
          },
        },
      });

      if (!existing) {
        await tx.freeSpendingBudget.create({
          data: {
            workspaceId: params.workspaceId,
            periodStartDate: params.periodStartDate,
            periodEndDate: params.periodEndDate,
            currency: params.defaultCurrency,
            initialAmount: params.actualRemainingAmount,
            remainingAmount: params.actualRemainingAmount,
          },
        });
        return;
      }

      const prev = new Decimal(existing.remainingAmount.toFixed(2));
      const actual = new Decimal(params.actualRemainingAmount);
      const diff = prev.minus(actual);

      await tx.freeSpendingBudget.update({
        where: { id: existing.id },
        data: {
          remainingAmount: actual.toFixed(2),
          ...(diff.isNegative()
            ? {
                initialAmount: new Decimal(existing.initialAmount.toFixed(2))
                  .plus(diff.abs())
                  .toFixed(2),
              }
            : {}),
        },
      });

      if (diff.gt(0)) {
        await tx.quickExpense.create({
          data: {
            freeSpendingBudgetId: existing.id,
            amount: diff.toFixed(2),
            label: params.note,
            occurredAt: params.now,
          },
        });
      }
    });
  }

  private mapPlan(plan: {
    id: string;
    workspaceId: string;
    stage: SavingsStageType;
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
  }): SavingsPlanRecord {
    return {
      id: plan.id,
      workspaceId: plan.workspaceId,
      stage: plan.stage,
      targetEmergencyMonths: plan.targetEmergencyMonths,
      fixedExpensesReference: plan.fixedExpensesReference.toFixed(2),
      currency: plan.currency,
      rules: plan.rules.map((r) => ({
        fixedPct: r.fixedPct.toFixed(2),
        freeSpendingPct: r.freeSpendingPct.toFixed(2),
        savingsPct: r.savingsPct.toFixed(2),
        emergencyShareOfSavingsPct: r.emergencyShareOfSavingsPct.toFixed(2),
        usdShareOfSavingsPct: r.usdShareOfSavingsPct.toFixed(2),
      })),
    };
  }

  private mapSource(row: {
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
  }): IncomeSourceRecord {
    const cfg = (row.configJson ?? {}) as { projects?: HourlyPoolProjectSpec[] };
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      name: row.name,
      kind: row.kind,
      currency: row.currency,
      fixedAmount: row.fixedAmount ? row.fixedAmount.toFixed(2) : null,
      projects: cfg.projects ?? [],
      salesCommissionPct: row.salesCommissionPct.toFixed(2),
      companyReinvestmentPct: row.companyReinvestmentPct.toFixed(2),
      expectedMinHours: row.expectedMinHours ? row.expectedMinHours.toFixed(2) : null,
      expectedMaxHours: row.expectedMaxHours ? row.expectedMaxHours.toFixed(2) : null,
    };
  }

  private mapEvent(row: {
    id: string;
    workspaceId: string;
    incomeSourceId: string;
    incomeSource: { name: string };
    status: IncomeEventRecord['status'];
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
  }): IncomeEventRecord {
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
      currency: row.currency,
      fxRateUsed: row.fxRateUsed.toFixed(6),
      netArsEquivalent: row.netArsEquivalent.toFixed(2),
      allocationJson: row.allocationJson,
      occurredAt: row.occurredAt,
      notes: row.notes,
    };
  }
}
