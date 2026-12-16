import Decimal from 'decimal.js';
import { daysBetweenArgentinaDates } from '../../../shared-kernel/Dates';
import { ValidationError } from '../../../shared-kernel/Errors';
import { Money } from '../../../shared-kernel/Money';

export interface YieldProjection {
  estimatedBalance: Money;
  accruedInterest: Money;
  daysElapsed: number;
}

function parseTna(raw: string): Decimal {
  try {
    const tna = new Decimal(raw || '0');
    if (!tna.isFinite() || tna.isNegative()) {
      throw new ValidationError('La TNA debe ser un numero finito no negativo', 'INVALID_TNA');
    }
    return tna;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError('TNA invalida', 'INVALID_TNA');
  }
}

/**
 * Calcula rendimiento compuesto diario de un FCI Money Market / Earn desde la ultima conciliacion.
 */
export function calculateAccruedDailyYield(
  anchorBalance: Money,
  annualNominalRatePct: string,
  anchorDate: Date,
  asOf: Date = new Date(),
): YieldProjection {
  const tna = parseTna(annualNominalRatePct);
  const daysElapsed = Math.max(0, daysBetweenArgentinaDates(anchorDate, asOf));

  if (daysElapsed === 0 || !anchorBalance.isPositive() || !tna.isPositive()) {
    return {
      estimatedBalance: anchorBalance.round(),
      accruedInterest: Money.zero(anchorBalance.currency),
      daysElapsed,
    };
  }

  const dailyFactor = tna.dividedBy(36500).plus(1);
  const compounded = anchorBalance.toDecimal().times(dailyFactor.pow(daysElapsed));
  const estimatedBalance = Money.from(compounded, anchorBalance.currency).round();
  const accruedInterest = estimatedBalance.subtract(anchorBalance.round());

  return {
    estimatedBalance,
    accruedInterest,
    daysElapsed,
  };
}

export function getEffectiveMonthlyRatePct(annualNominalRatePct: string): string {
  const tna = parseTna(annualNominalRatePct);
  if (!tna.isPositive()) return '0.00';
  const dailyFactor = tna.dividedBy(36500).plus(1);
  const monthlyPct = dailyFactor.pow(new Decimal(365).dividedBy(12)).minus(1).times(100);
  return monthlyPct.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}
