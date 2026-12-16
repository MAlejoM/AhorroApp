import * as v from 'valibot';
import { CurrencyCodeSchema } from '../constants/currencies';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DecimalStrSchema = v.pipe(v.string(), v.regex(/^\d{1,12}(\.\d{1,8})?$/, 'Monto invalido'));
const PositiveDecimalStrSchema = v.pipe(
  v.string(),
  v.regex(/^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,8})?$/, 'El monto debe ser mayor a cero'),
);
const SignedDecimalStrSchema = v.pipe(
  v.string(),
  v.regex(/^-?(?!0+(\.0+)?$)\d{1,12}(\.\d{1,8})?$/, 'Monto de ajuste invalido'),
);
const TnaStrSchema = v.pipe(v.string(), v.regex(/^\d{1,3}(\.\d{1,4})?$/, 'TNA invalida'));

export const AccountInstitutionSchema = v.picklist([
  'MERCADO_PAGO',
  'COCOS',
  'BINANCE',
  'PPI',
  'BANK',
  'CASH',
  'OTHER',
]);

export const CreateAccountSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(60)),
  institution: AccountInstitutionSchema,
  currency: CurrencyCodeSchema,
  initialBalance: DecimalStrSchema,
  isLiquidEmergency: v.optional(v.boolean(), false),
  visibility: v.optional(v.picklist(['PRIVATE_TO_OWNER', 'WORKSPACE_SHARED']), 'PRIVATE_TO_OWNER'),
  annualNominalRatePct: v.optional(TnaStrSchema),
});

export const UpdateAccountSchema = v.object({
  name: v.optional(v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(60))),
  institution: v.optional(AccountInstitutionSchema),
  isLiquidEmergency: v.optional(v.boolean()),
  visibility: v.optional(v.picklist(['PRIVATE_TO_OWNER', 'WORKSPACE_SHARED'])),
  annualNominalRatePct: v.optional(v.nullable(TnaStrSchema)),
});

export const ReconcileAccountSchema = v.object({
  actualBalance: DecimalStrSchema,
  annualNominalRatePct: v.optional(TnaStrSchema),
  note: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(160))),
});

export const RecordAccountMovementSchema = v.object({
  kind: v.picklist(['ADJUSTMENT', 'RECONCILIATION']),
  amount: v.optional(SignedDecimalStrSchema),
  newBalance: v.optional(DecimalStrSchema),
  note: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(160))),
  occurredAt: v.optional(v.pipe(v.string(), v.maxLength(40))),
});

export const TransferBetweenAccountsSchema = v.object({
  fromAccountId: v.pipe(v.string(), v.regex(UUID_REGEX, 'Cuenta origen invalida')),
  toAccountId: v.pipe(v.string(), v.regex(UUID_REGEX, 'Cuenta destino invalida')),
  amount: PositiveDecimalStrSchema,
  targetAmount: v.optional(PositiveDecimalStrSchema),
  note: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(160))),
  occurredAt: v.optional(v.pipe(v.string(), v.maxLength(40))),
});

export type CreateAccountInput = v.InferOutput<typeof CreateAccountSchema>;
export type UpdateAccountInput = v.InferOutput<typeof UpdateAccountSchema>;
export type ReconcileAccountInput = v.InferOutput<typeof ReconcileAccountSchema>;
export type RecordAccountMovementInput = v.InferOutput<typeof RecordAccountMovementSchema>;
export type TransferBetweenAccountsInput = v.InferOutput<typeof TransferBetweenAccountsSchema>;

export interface AccountMovementDTO {
  id: string;
  accountId: string;
  counterpartyAccountId: string | null;
  kind: 'RECONCILIATION' | 'ADJUSTMENT' | 'TRANSFER_IN' | 'TRANSFER_OUT';
  amount: string;
  balanceAfter: string;
  note: string | null;
  occurredAt: string;
}

export interface FinancialAccountDTO {
  id: string;
  workspaceId: string;
  name: string;
  institution: v.InferOutput<typeof AccountInstitutionSchema>;
  integrationLevel: 'API_READ_ONLY' | 'AUTO_YIELD' | 'SMART_IMPORT_MANUAL';
  visibility: 'PRIVATE_TO_OWNER' | 'WORKSPACE_SHARED';
  currency: string;
  anchorBalance: string;
  estimatedBalance: string;
  estimatedArs: string;
  estimatedUsd: string;
  isLiquidEmergency: boolean;
  annualNominalRatePct: string | null;
  accruedSinceAnchor: string;
  lastReconciledAt: string;
}

export interface FxRateDTO {
  rateType: 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO' | 'MANUAL';
  buyRate: string;
  sellRate: string;
  observedAt: string;
  source: string;
  isStale?: boolean;
  isFallback?: boolean;
}

export interface CoverageAlertDTO {
  id: string;
  alertType: 'EMERGENCY_FUND_REACHED' | 'FX_COVERAGE_WARNING' | 'EMERGENCY_RESERVE_LOW';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
}

export interface CopilotSummaryDTO {
  workspaceId: string;
  workspaceType: 'PERSONAL' | 'SHARED';
  stage: 'ONBOARDING' | 'BUILDING_EMERGENCY_FUND' | 'DIVERSIFYING' | 'WEALTH_GROWTH';
  suggestedNextStage: 'ONBOARDING' | 'BUILDING_EMERGENCY_FUND' | 'DIVERSIFYING' | 'WEALTH_GROWTH' | null;
  canonicalFxRateType: 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO';
  totalPortfolioArs: string;
  totalPortfolioUsd: string;
  liquidEmergencyArs: string;
  targetEmergencyArs: string;
  emergencyProgressPct: string;
  companyReinvestmentTotalUsd: string;
  companyReinvestmentTotalArs: string;
  referenceFxOficial: string;
  referenceFxMep: string;
  referenceFxCrypto: string;
  alerts: CoverageAlertDTO[];
}
