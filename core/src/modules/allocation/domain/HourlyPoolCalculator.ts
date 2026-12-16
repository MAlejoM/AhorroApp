import Decimal from 'decimal.js';
import { Money } from '../../../shared-kernel/Money';
import { ValidationError } from '../../../shared-kernel/Errors';

export interface HourlyPoolProjectSpec {
  name: string;
  hourlyRateUsd: string;
  fixedTeamHours: string;
}

export interface HourlyPoolInput {
  projects: HourlyPoolProjectSpec[];
  personalHoursWorked: string;
  salesCommissionPct: string;
  companyReinvestmentPct: string;
  fxRateToArs: string;
}

export interface HourlyPoolCalculation {
  teamTotalHours: string;
  teamGrossUsd: Money;
  weightedHourlyGrossUsd: string;
  weightedHourlyPostCommissionUsd: string;
  personalGrossUsd: Money;
  salesCommissionUsd: Money;
  companyReinvestmentUsd: Money;
  companyReinvestmentArs: Money;
  netTakeHomeUsd: Money;
  netTakeHomeArs: Money;
}

function parseDecimal(raw: string, message: string, code: string): Decimal {
  try {
    const parsed = new Decimal(raw);
    if (!parsed.isFinite()) {
      throw new ValidationError(message, code);
    }
    return parsed;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError(message, code);
  }
}

/**
 * Calcula liquidacion exacta bajo esquema de bolsa horaria compartida en USD,
 * comision comercial, retencion de reinversion empresarial y conversion a ARS.
 */
export function calculateHourlyPoolIncome(input: HourlyPoolInput): HourlyPoolCalculation {
  if (input.projects.length === 0) {
    throw new ValidationError('Debe haber al menos un proyecto en la grilla horaria', 'EMPTY_PROJECT_POOL');
  }

  let totalHours = new Decimal(0);
  let totalGrossUsd = new Decimal(0);

  for (const project of input.projects) {
    const rate = parseDecimal(project.hourlyRateUsd, `Proyecto invalido en grilla: ${project.name}`, 'INVALID_POOL_PROJECT');
    const hours = parseDecimal(project.fixedTeamHours, `Proyecto invalido en grilla: ${project.name}`, 'INVALID_POOL_PROJECT');
    if (rate.lte(0) || hours.lte(0)) {
      throw new ValidationError(`Proyecto invalido en grilla: ${project.name}`, 'INVALID_POOL_PROJECT');
    }
    totalHours = totalHours.plus(hours);
    totalGrossUsd = totalGrossUsd.plus(rate.times(hours));
  }

  const personalHours = parseDecimal(
    input.personalHoursWorked,
    'Las horas trabajadas deben ser mayores a cero',
    'INVALID_HOURS',
  );
  if (personalHours.lte(0)) {
    throw new ValidationError('Las horas trabajadas deben ser mayores a cero', 'INVALID_HOURS');
  }

  const commissionPct = parseDecimal(
    input.salesCommissionPct || '0',
    'Porcentaje de comision invalido',
    'INVALID_DEDUCTION_PCT',
  );
  const reinvestmentPct = parseDecimal(
    input.companyReinvestmentPct || '0',
    'Porcentaje de retencion invalido',
    'INVALID_DEDUCTION_PCT',
  );
  if (
    commissionPct.isNegative() ||
    commissionPct.gte(100) ||
    reinvestmentPct.isNegative() ||
    reinvestmentPct.gte(100)
  ) {
    throw new ValidationError('Porcentaje de comision o retencion invalido', 'INVALID_DEDUCTION_PCT');
  }

  const fx = parseDecimal(input.fxRateToArs, 'El tipo de cambio debe ser mayor a cero', 'INVALID_FX_RATE');
  if (fx.lte(0)) {
    throw new ValidationError('El tipo de cambio debe ser mayor a cero', 'INVALID_FX_RATE');
  }

  const weightedHourlyGross = totalGrossUsd.dividedBy(totalHours);
  const commissionFactor = new Decimal(1).minus(commissionPct.dividedBy(100));
  const weightedHourlyNetCommission = weightedHourlyGross.times(commissionFactor);

  const personalGrossUsd = Money.from(weightedHourlyGross.times(personalHours), 'USD').round();
  const postCommissionUsd = Money.from(weightedHourlyNetCommission.times(personalHours), 'USD').round();
  const salesCommissionUsd = personalGrossUsd.subtract(postCommissionUsd);
  const companyReinvestmentUsd = postCommissionUsd.percentage(reinvestmentPct);
  const netTakeHomeUsd = postCommissionUsd.subtract(companyReinvestmentUsd);

  const companyReinvestmentArs = companyReinvestmentUsd.convert(fx, 'ARS', 'MULTIPLY');
  const netTakeHomeArs = netTakeHomeUsd.convert(fx, 'ARS', 'MULTIPLY');

  return {
    teamTotalHours: totalHours.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    teamGrossUsd: Money.from(totalGrossUsd, 'USD').round(),
    weightedHourlyGrossUsd: weightedHourlyGross.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    weightedHourlyPostCommissionUsd: weightedHourlyNetCommission
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      .toFixed(2),
    personalGrossUsd,
    salesCommissionUsd,
    companyReinvestmentUsd,
    companyReinvestmentArs,
    netTakeHomeUsd,
    netTakeHomeArs,
  };
}
