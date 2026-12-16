import * as v from 'valibot';
import { CurrencyCodeSchema } from '../constants/currencies';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const POSITIVE_NONZERO = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,6})?$/;

const DecimalStrSchema = v.pipe(
  v.string(),
  v.regex(/^\d{1,12}(\.\d{1,6})?$/, 'Numero decimal invalido'),
);

const PositiveDecimalStrSchema = v.pipe(
  v.string(),
  v.regex(POSITIVE_NONZERO, 'El valor debe ser mayor a cero'),
);

const BoundedPctStrSchema = v.pipe(
  v.string(),
  v.regex(/^\d{1,3}(\.\d{1,2})?$/, 'Porcentaje invalido'),
);

export const HourlyPoolProjectSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(60)),
  hourlyRateUsd: PositiveDecimalStrSchema,
  fixedTeamHours: PositiveDecimalStrSchema,
});

export const UpsertIncomeSourceSchema = v.object({
  id: v.optional(v.pipe(v.string(), v.regex(UUID_REGEX, 'ID de fuente invalido'))),
  name: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(80)),
  kind: v.picklist(['FIXED', 'HOURLY_POOL']),
  currency: v.optional(v.picklist(['ARS', 'USD']), 'USD'),
  fixedAmount: v.optional(PositiveDecimalStrSchema),
  projects: v.optional(v.pipe(v.array(HourlyPoolProjectSchema), v.maxLength(30))),
  salesCommissionPct: v.optional(BoundedPctStrSchema, '0'),
  companyReinvestmentPct: v.optional(BoundedPctStrSchema, '0'),
  expectedMinHours: v.optional(DecimalStrSchema),
  expectedMaxHours: v.optional(DecimalStrSchema),
});

export const RecordIncomeSchema = v.object({
  incomeSourceId: v.pipe(v.string(), v.regex(UUID_REGEX, 'incomeSourceId invalido')),
  hoursWorked: v.optional(PositiveDecimalStrSchema),
  grossAmountOverride: v.optional(PositiveDecimalStrSchema),
  fxRateOverride: v.optional(PositiveDecimalStrSchema),
  fxRateType: v.optional(v.picklist(['OFICIAL', 'MEP', 'CCL', 'CRYPTO', 'MANUAL']), 'OFICIAL'),
  projectsOverride: v.optional(v.pipe(v.array(HourlyPoolProjectSchema), v.maxLength(30))),
  occurredAt: v.optional(v.pipe(v.string(), v.maxLength(40))),
  notes: v.optional(v.pipe(v.string(), v.maxLength(160))),
});

export const ConfigureSavingsPlanSchema = v.object({
  fixedExpensesReference: DecimalStrSchema,
  currency: v.optional(v.picklist(['ARS', 'USD']), 'ARS'),
  targetEmergencyMonths: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(24)),
  fixedPct: BoundedPctStrSchema,
  freeSpendingPct: BoundedPctStrSchema,
  savingsPct: BoundedPctStrSchema,
  emergencyShareOfSavingsPct: v.optional(BoundedPctStrSchema, '100'),
  usdShareOfSavingsPct: v.optional(BoundedPctStrSchema, '0'),
});

export const ConfirmSavingsStageSchema = v.object({
  targetStage: v.picklist(['BUILDING_EMERGENCY_FUND', 'DIVERSIFYING', 'WEALTH_GROWTH']),
});

export type HourlyPoolProjectInput = v.InferOutput<typeof HourlyPoolProjectSchema>;
export type UpsertIncomeSourceInput = v.InferOutput<typeof UpsertIncomeSourceSchema>;
export type RecordIncomeInput = v.InferOutput<typeof RecordIncomeSchema>;
export type ConfigureSavingsPlanInput = v.InferOutput<typeof ConfigureSavingsPlanSchema>;
export type ConfirmSavingsStageInput = v.InferOutput<typeof ConfirmSavingsStageSchema>;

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
