import Decimal from 'decimal.js';
import { Money } from '../../../shared-kernel/Money';
import { daysBetweenArgentinaDates, endOfArgentinaMonthUtc, toArgentinaDateKey } from '../../../shared-kernel/Dates';

export interface FreeSpendingAllowances {
  dailyAllowance: Money;
  weeklyAllowance: Money;
  daysRemainingInMonth: number;
}

/**
 * Calcula disponible diario y semanal sin culpa en zona horaria Argentina.
 */
export function calculateFreeSpendingAllowances(
  remainingAmount: Money,
  referenceDate: Date = new Date(),
): FreeSpendingAllowances {
  const dateKey = toArgentinaDateKey(referenceDate);
  const parts = dateKey.split('-');
  const year = Number.parseInt(parts[0] ?? '2026', 10);
  const month = Number.parseInt(parts[1] ?? '1', 10);
  const monthEnd = endOfArgentinaMonthUtc(year, month);

  const daysRemaining = Math.max(1, daysBetweenArgentinaDates(referenceDate, monthEnd) + 1);

  if (!remainingAmount.isPositive()) {
    return {
      dailyAllowance: Money.zero(remainingAmount.currency),
      weeklyAllowance: Money.zero(remainingAmount.currency),
      daysRemainingInMonth: daysRemaining,
    };
  }

  const dailyRaw = remainingAmount.toDecimal().dividedBy(daysRemaining);
  const dailyAllowance = Money.from(dailyRaw, remainingAmount.currency).round();

  const weeksRemaining = new Decimal(daysRemaining).dividedBy(7);
  const weeklyRaw = weeksRemaining.lte(1)
    ? remainingAmount.toDecimal()
    : remainingAmount.toDecimal().dividedBy(weeksRemaining);
  const weeklyAllowance = Money.from(weeklyRaw, remainingAmount.currency).round();

  return {
    dailyAllowance,
    weeklyAllowance,
    daysRemainingInMonth: daysRemaining,
  };
}
