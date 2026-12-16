import type { HourlyPoolProjectSpec } from './HourlyPoolCalculator';
import type { SavingsStageType } from './SavingsPlan';

export interface WorkspaceAccessRecord {
  role: 'OWNER' | 'MEMBER';
  workspace: {
    id: string;
    type: 'PERSONAL' | 'SHARED';
    baseCurrency: string;
  };
}

export interface AllocationRuleRecord {
  fixedPct: string;
  freeSpendingPct: string;
  savingsPct: string;
  emergencyShareOfSavingsPct: string;
  usdShareOfSavingsPct: string;
}

export interface SavingsPlanRecord {
  id: string;
  workspaceId: string;
  stage: SavingsStageType;
  targetEmergencyMonths: number;
  fixedExpensesReference: string;
  currency: string;
  rules: AllocationRuleRecord[];
}

export interface IncomeSourceRecord {
  id: string;
  workspaceId: string;
  name: string;
  kind: 'FIXED' | 'HOURLY_POOL';
  currency: string;
  fixedAmount: string | null;
  projects: HourlyPoolProjectSpec[];
  salesCommissionPct: string;
  companyReinvestmentPct: string;
  expectedMinHours: string | null;
  expectedMaxHours: string | null;
}

export interface IncomeEventRecord {
  id: string;
  workspaceId: string;
  incomeSourceId: string;
  incomeSourceName: string;
  status: 'DRAFT' | 'CONFIRMED' | 'ALLOCATED' | 'CANCELLED';
  hoursWorked: string | null;
  grossUsd: string | null;
  commissionUsd: string | null;
  companyReinvestmentUsd: string | null;
  companyReinvestmentArs: string | null;
  netAmount: string;
  currency: string;
  fxRateUsed: string;
  netArsEquivalent: string;
  allocationJson: unknown;
  occurredAt: Date;
  notes: string | null;
}

export interface QuickExpenseRecord {
  id: string;
  amount: string;
  label: string;
  occurredAt: Date;
}

export interface FreeSpendingBudgetRecord {
  id: string;
  periodStartDate: Date;
  periodEndDate: Date;
  currency: string;
  initialAmount: string;
  remainingAmount: string;
  expenses: QuickExpenseRecord[];
}

export interface IAllocationRepository {
  getWorkspaceAccess(userId: string, workspaceId: string): Promise<WorkspaceAccessRecord | null>;
  workspaceExists(workspaceId: string): Promise<boolean>;
  getSavingsPlan(workspaceId: string): Promise<SavingsPlanRecord | null>;
  saveConfiguredSavingsPlan(params: {
    planId: string;
    stage: SavingsStageType;
    targetEmergencyMonths: number;
    fixedExpensesReference: string;
    currency: 'ARS' | 'USD';
    ruleName: string;
    rule: AllocationRuleRecord;
  }): Promise<SavingsPlanRecord>;
  updateSavingsPlanStage(planId: string, stage: SavingsStageType): Promise<SavingsPlanRecord>;
  listIncomeSources(workspaceId: string): Promise<IncomeSourceRecord[]>;
  findIncomeSource(workspaceId: string, sourceId: string): Promise<IncomeSourceRecord | null>;
  upsertIncomeSource(params: {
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
  }): Promise<IncomeSourceRecord | null>;
  listIncomeEvents(workspaceId: string): Promise<IncomeEventRecord[]>;
  recordIncomeAndCreditBudget(params: {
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
  }): Promise<IncomeEventRecord>;
  getFreeSpendingBudget(workspaceId: string, periodStartDate: Date): Promise<FreeSpendingBudgetRecord | null>;
  addQuickExpense(params: {
    workspaceId: string;
    periodStartDate: Date;
    periodEndDate: Date;
    defaultCurrency: 'ARS' | 'USD';
    amount: string;
    label: string;
    occurredAt: Date;
  }): Promise<void>;
  reconcileFreeSpendingBudget(params: {
    workspaceId: string;
    periodStartDate: Date;
    periodEndDate: Date;
    defaultCurrency: 'ARS' | 'USD';
    actualRemainingAmount: string;
    note: string;
    now: Date;
  }): Promise<void>;
}
