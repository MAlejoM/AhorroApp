import Decimal from 'decimal.js';
import { ValidationError } from '../../../shared-kernel/Errors';
import type { SavingsStageType } from '../../allocation/domain/SavingsPlan';
import { getEffectiveMonthlyRatePct } from './YieldCalculator';

export interface DomainCoverageAlert {
  id: string;
  alertType: 'EMERGENCY_FUND_REACHED' | 'FX_COVERAGE_WARNING' | 'EMERGENCY_RESERVE_LOW';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
}

export interface CoverageEvaluationInput {
  stage: SavingsStageType;
  liquidEmergencyArs: string;
  targetEmergencyArs: string;
  highestFciTnaPct: string | null;
  fxMonthlyChangePct: string | null;
}

function parseFinite(raw: string, field: string): Decimal {
  try {
    const dec = new Decimal(raw || '0');
    if (!dec.isFinite()) {
      throw new ValidationError(`Valor decimal invalido en ${field}`, 'INVALID_DECIMAL');
    }
    return dec;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError(`Valor decimal invalido en ${field}`, 'INVALID_DECIMAL');
  }
}

export function evaluateCoverageAlerts(input: CoverageEvaluationInput): DomainCoverageAlert[] {
  const alerts: DomainCoverageAlert[] = [];
  const liquid = parseFinite(input.liquidEmergencyArs, 'liquidEmergencyArs');
  const target = parseFinite(input.targetEmergencyArs, 'targetEmergencyArs');

  if (target.gt(0)) {
    if (input.stage === 'BUILDING_EMERGENCY_FUND' && liquid.gte(target)) {
      alerts.push({
        id: 'emergency-reached',
        alertType: 'EMERGENCY_FUND_REACHED',
        severity: 'INFO',
        title: 'Colchon de liquidez completado',
        message: 'Ya cubriste tu meta liquida. Podes pasar a Etapa Diversificacion (50% FCI / 50% USD).',
      });
    } else if (
      (input.stage === 'DIVERSIFYING' || input.stage === 'WEALTH_GROWTH') &&
      liquid.lt(target.times('0.8'))
    ) {
      alerts.push({
        id: 'emergency-low',
        alertType: 'EMERGENCY_RESERVE_LOW',
        severity: 'WARNING',
        title: 'Reserva liquida por debajo del 80%',
        message: 'Conviene priorizar aportes al FCI liquido hasta recomponer tu colchon de emergencia.',
      });
    }
  }

  if (input.highestFciTnaPct && input.fxMonthlyChangePct) {
    const monthlyYield = parseFinite(getEffectiveMonthlyRatePct(input.highestFciTnaPct), 'highestFciTnaPct');
    const fxChange = parseFinite(input.fxMonthlyChangePct, 'fxMonthlyChangePct');
    if (fxChange.gt(monthlyYield)) {
      alerts.push({
        id: 'fx-coverage-warning',
        alertType: 'FX_COVERAGE_WARNING',
        severity: 'WARNING',
        title: 'Cobertura cambiaria en atencion',
        message: `El dolar vario ${fxChange.toFixed(2)}% en 30 dias vs ${monthlyYield.toFixed(2)}% mensual de tu FCI. Evalua dolarizar excedentes.`,
      });
    }
  }

  return alerts;
}
