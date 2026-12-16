import * as v from 'valibot';

const POSITIVE_FIAT_REGEX = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/;
const NON_NEGATIVE_FIAT_REGEX = /^\d{1,12}(\.\d{1,2})?$/;

export const AddQuickExpenseSchema = v.object({
  amount: v.pipe(v.string(), v.regex(POSITIVE_FIAT_REGEX, 'Monto invalido')),
  label: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(60))),
  occurredAt: v.optional(v.pipe(v.string(), v.maxLength(40))),
});

export const ReconcileFreeSpendingSchema = v.object({
  actualRemainingAmount: v.pipe(v.string(), v.regex(NON_NEGATIVE_FIAT_REGEX, 'Monto invalido')),
  note: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80))),
});

export type AddQuickExpenseInput = v.InferOutput<typeof AddQuickExpenseSchema>;
export type ReconcileFreeSpendingInput = v.InferOutput<typeof ReconcileFreeSpendingSchema>;

export interface QuickExpenseDTO {
  id: string;
  amount: string;
  label: string;
  occurredAt: string;
}

export interface FreeSpendingStatusDTO {
  budgetId: string | null;
  periodStartDate: string;
  periodEndDate: string;
  currency: 'ARS' | 'USD';
  initialAmount: string;
  remainingAmount: string;
  dailyAllowance: string;
  weeklyAllowance: string;
  daysRemainingInMonth: number;
  recentExpenses: QuickExpenseDTO[];
}
