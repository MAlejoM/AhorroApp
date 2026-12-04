import * as v from 'valibot';

const DecimalStrSchema = v.pipe(v.string(), v.regex(/^\d+(\.\d{1,2})?$/, 'Monto invalido'));

export const AddQuickExpenseSchema = v.object({
  amount: DecimalStrSchema,
  label: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(60))),
  occurredAt: v.optional(v.string()),
});

export const ReconcileFreeSpendingSchema = v.object({
  actualRemainingAmount: DecimalStrSchema,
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
