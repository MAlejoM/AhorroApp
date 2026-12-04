import Decimal from 'decimal.js';
import type { CoverageAlertDTO } from '@ahorroapp/shared';
import type { SavingsStageType } from '../../allocation/domain/SavingsPlan';
import { getEffectiveMonthlyRatePct } from './YieldCalculator';

export interface CoverageEvaluationInput {
  stage: SavingsStageType;
  liquidEmergencyArs: string;
  targetEmergencyArs: string;
  highestFciTnaPct: string | null;
  fxMonthlyChangePct: string | null;
}

export function evaluateCoverageAlerts(input: CoverageEvaluationInput): CoverageAlertDTO[] {
  const alerts: CoverageAlertDTO[] = [];
  const liquid = new Decimal(input.liquidEmergencyArs || '0');
  const target = new Decimal(input.targetEmergencyArs || '0');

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
    const monthlyYield = new Decimal(getEffectiveMonthlyRatePct(input.highestFciTnaPct));
    const fxChange = new Decimal(input.fxMonthlyChangePct);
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
