import * as v from 'valibot';
import { CurrencyCodeSchema } from '../constants/currencies';

const DecimalStrSchema = v.pipe(v.string(), v.regex(/^\d+(\.\d{1,8})?$/, 'Monto invalido'));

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
  annualNominalRatePct: v.optional(v.pipe(v.string(), v.regex(/^\d+(\.\d{1,4})?$/, 'TNA invalida'))),
});

export const ReconcileAccountSchema = v.object({
  actualBalance: DecimalStrSchema,
  annualNominalRatePct: v.optional(v.pipe(v.string(), v.regex(/^\d+(\.\d{1,4})?$/, 'TNA invalida'))),
});

export type CreateAccountInput = v.InferOutput<typeof CreateAccountSchema>;
export type ReconcileAccountInput = v.InferOutput<typeof ReconcileAccountSchema>;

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
  totalPortfolioArs: string;
  totalPortfolioUsd: string;
  liquidEmergencyArs: string;
  targetEmergencyArs: string;
  emergencyProgressPct: string;
  companyReinvestmentTotalUsd: string;
  companyReinvestmentTotalArs: string;
  referenceFxOficial: string;
  referenceFxMep: string;
  alerts: CoverageAlertDTO[];
}
