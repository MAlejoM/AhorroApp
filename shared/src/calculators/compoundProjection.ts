import Decimal from 'decimal.js';

export interface CompoundProjectionInput {
  initialBalance: string;
  monthlyContribution: string;
  annualNominalRatePct: string;
  months: number;
  fxRate?: string;
}

export interface CompoundProjectionPoint {
  month: number;
  contributedTotal: string;
  interestTotal: string;
  balance: string;
  balanceUsd: string;
}

export interface CompoundProjectionResult {
  effectiveMonthlyRatePct: string;
  finalBalance: string;
  finalContributed: string;
  finalInterest: string;
  finalBalanceUsd: string;
  points: CompoundProjectionPoint[];
}

function parseSafeDecimal(raw: string | undefined, fallback: string, minZero = true): Decimal {
  if (!raw) return new Decimal(fallback);
  const normalized = raw.trim().replace(',', '.');
  if (!normalized || normalized === '.' || normalized === '-' || normalized === '+') {
    return new Decimal(fallback);
  }
  try {
    const parsed = new Decimal(normalized);
    if (!parsed.isFinite()) return new Decimal(fallback);
    if (minZero && parsed.isNegative()) return new Decimal(fallback);
    return parsed;
  } catch {
    return new Decimal(fallback);
  }
}

/**
 * Proyeccion de interes compuesto con capitalizacion diaria en FCI (base 365 dias).
 * Asume aportes a fin de cada mes.
 */
export function calculateCompoundProjection(
  input: CompoundProjectionInput,
): CompoundProjectionResult {
  const initial = parseSafeDecimal(input.initialBalance, '0', true);
  const contribution = parseSafeDecimal(input.monthlyContribution, '0', true);
  const tnaPct = parseSafeDecimal(input.annualNominalRatePct, '0', true);
  const fx = parseSafeDecimal(input.fxRate, '1', true);
  const safeMonths = Number.isFinite(input.months) ? input.months : 12;
  const months = Math.max(1, Math.min(60, Math.trunc(safeMonths)));

  const dailyRate = tnaPct.dividedBy(36500);
  const monthlyFactor = dailyRate.plus(1).pow(new Decimal(365).dividedBy(12));
  const effectiveMonthlyPct = monthlyFactor.minus(1).times(100);

  let balance = initial;
  let contributed = initial;
  const points: CompoundProjectionPoint[] = [];

  for (let month = 1; month <= months; month += 1) {
    balance = balance.times(monthlyFactor).plus(contribution);
    contributed = contributed.plus(contribution);
    const interest = balance.minus(contributed);
    const usd = fx.gt(0) ? balance.dividedBy(fx) : new Decimal(0);

    points.push({
      month,
      contributedTotal: contributed.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      interestTotal: interest.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      balance: balance.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      balanceUsd: usd.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    });
  }

  const last = points[points.length - 1];
  return {
    effectiveMonthlyRatePct: effectiveMonthlyPct.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    finalBalance: last?.balance ?? initial.toFixed(2),
    finalContributed: last?.contributedTotal ?? initial.toFixed(2),
    finalInterest: last?.interestTotal ?? '0.00',
    finalBalanceUsd: last?.balanceUsd ?? '0.00',
    points,
  };
}
