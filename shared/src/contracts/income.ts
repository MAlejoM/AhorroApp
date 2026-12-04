import * as v from 'valibot';
import { CurrencyCodeSchema } from '../constants/currencies';

const DecimalStrSchema = v.pipe(v.string(), v.regex(/^\d+(\.\d{1,6})?$/, 'Numero decimal invalido'));

export const HourlyPoolProjectSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(60)),
  hourlyRateUsd: DecimalStrSchema,
  fixedTeamHours: DecimalStrSchema,
});

export const UpsertIncomeSourceSchema = v.object({
  id: v.optional(v.string()),
  name: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(80)),
  kind: v.picklist(['FIXED', 'HOURLY_POOL']),
  currency: v.optional(v.picklist(['ARS', 'USD']), 'USD'),
  fixedAmount: v.optional(DecimalStrSchema),
  projects: v.optional(v.array(HourlyPoolProjectSchema)),
  salesCommissionPct: v.optional(DecimalStrSchema, '0'),
  companyReinvestmentPct: v.optional(DecimalStrSchema, '0'),
  expectedMinHours: v.optional(DecimalStrSchema),
  expectedMaxHours: v.optional(DecimalStrSchema),
});

export const RecordIncomeSchema = v.object({
  incomeSourceId: v.string(),
  hoursWorked: v.optional(DecimalStrSchema),
  grossAmountOverride: v.optional(DecimalStrSchema),
  fxRateOverride: v.optional(DecimalStrSchema),
  fxRateType: v.optional(v.picklist(['OFICIAL', 'MEP', 'CCL', 'CRYPTO', 'MANUAL']), 'OFICIAL'),
  projectsOverride: v.optional(v.array(HourlyPoolProjectSchema)),
  occurredAt: v.optional(v.string()),
  notes: v.optional(v.pipe(v.string(), v.maxLength(160))),
});

export const ConfigureSavingsPlanSchema = v.object({
  fixedExpensesReference: DecimalStrSchema,
  currency: v.optional(v.picklist(['ARS', 'USD']), 'ARS'),
  targetEmergencyMonths: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(24)),
  fixedPct: DecimalStrSchema,
  freeSpendingPct: DecimalStrSchema,
  savingsPct: DecimalStrSchema,
  emergencyShareOfSavingsPct: v.optional(DecimalStrSchema, '100'),
  usdShareOfSavingsPct: v.optional(DecimalStrSchema, '0'),
});

export type HourlyPoolProjectInput = v.InferOutput<typeof HourlyPoolProjectSchema>;
export type UpsertIncomeSourceInput = v.InferOutput<typeof UpsertIncomeSourceSchema>;
export type RecordIncomeInput = v.InferOutput<typeof RecordIncomeSchema>;
export type ConfigureSavingsPlanInput = v.InferOutput<typeof ConfigureSavingsPlanSchema>;

export interface IncomeSourceDTO {
  id: string;
  workspaceId: string;
  name: string;
  kind: 'FIXED' | 'HOURLY_POOL';
  currency: 'ARS' | 'USD';
  fixedAmount: string | null;
  projects: HourlyPoolProjectInput[];
  salesCommissionPct: string;
  companyReinvestmentPct: string;
  expectedMinHours: string | null;
  expectedMaxHours: string | null;
}

export interface AllocationBreakdownDTO {
  fixedAmount: string;
  freeSpendingAmount: string;
  savingsAmount: string;
  emergencyBucketAmount: string;
  usdBucketAmount: string;
  currency: 'ARS' | 'USD';
}

export interface IncomeEventDTO {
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
  currency: 'ARS' | 'USD';
  fxRateUsed: string;
  netArsEquivalent: string;
  allocation: AllocationBreakdownDTO;
  occurredAt: string;
  notes: string | null;
}

export interface SavingsPlanDTO {
  id: string;
  workspaceId: string;
  stage: 'ONBOARDING' | 'BUILDING_EMERGENCY_FUND' | 'DIVERSIFYING' | 'WEALTH_GROWTH';
  targetEmergencyMonths: number;
  fixedExpensesReference: string;
  targetEmergencyAmount: string;
  currency: 'ARS' | 'USD';
  rule: {
    fixedPct: string;
    freeSpendingPct: string;
    savingsPct: string;
    emergencyShareOfSavingsPct: string;
    usdShareOfSavingsPct: string;
  };
}

export const CurrencyAmountSchema = v.object({
  amount: DecimalStrSchema,
  currency: CurrencyCodeSchema,
});
