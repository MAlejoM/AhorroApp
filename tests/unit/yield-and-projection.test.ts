import { describe, expect, it } from 'vitest';
import { calculateCompoundProjection } from '@ahorroapp/shared';
import {
  calculateAccruedDailyYield,
  calculateFreeSpendingAllowances,
  evaluateCoverageAlerts,
  getEffectiveMonthlyRatePct,
  Money,
} from '@ahorroapp/core';

describe('YieldCalculator, FreeSpending, CoverageAlerts & CompoundProjection', () => {
  it('accrues daily FCI yield in Argentina calendar days', () => {
    const anchor = Money.from('1000000', 'ARS');
    const anchorDate = new Date('2026-11-01T12:00:00-03:00');
    const thirtyDaysLater = new Date('2026-12-01T12:00:00-03:00');

    const res = calculateAccruedDailyYield(anchor, '26', anchorDate, thirtyDaysLater);
    expect(res.daysElapsed).toBe(30);
    expect(Number.parseFloat(res.accruedInterest.toFixed())).toBeGreaterThan(21500);
    expect(getEffectiveMonthlyRatePct('26')).toBe('2.19');
  });

  it('computes daily and weekly free spending allowances in Argentina TZ', () => {
    // 2026-12-22 -> quedan 10 dias en diciembre (22..31 inclusive)
    const refDate = new Date('2026-12-22T23:00:00-03:00');
    const allowances = calculateFreeSpendingAllowances(Money.from('100000', 'ARS'), refDate);

    expect(allowances.daysRemainingInMonth).toBe(10);
    expect(allowances.dailyAllowance.toFixed()).toBe('10000.00');
    expect(Number.parseFloat(allowances.weeklyAllowance.toFixed())).toBeCloseTo(70000, 1);
  });

  it('projects compound interest over 12 months matching 26% TNA scenario', () => {
    const proj = calculateCompoundProjection({
      initialBalance: '0',
      monthlyContribution: '705099',
      annualNominalRatePct: '26',
      months: 12,
      fxRate: '1618',
    });

    expect(proj.points).toHaveLength(12);
    expect(proj.effectiveMonthlyRatePct).toBe('2.19');
    expect(Number.parseFloat(proj.finalBalance)).toBeGreaterThan(9500000);
    expect(Number.parseFloat(proj.finalInterest)).toBeGreaterThan(1000000);
  });

  it('emits FX coverage warning when USD rises faster than monthly FCI rate', () => {
    const alerts = evaluateCoverageAlerts({
      stage: 'DIVERSIFYING',
      liquidEmergencyArs: '1500000',
      targetEmergencyArs: '1000000',
      highestFciTnaPct: '26',
      fxMonthlyChangePct: '4.50',
    });

    expect(alerts.some((a) => a.alertType === 'FX_COVERAGE_WARNING')).toBe(true);
  });

  it('handles partial, comma-decimal, empty, or negative inputs in simulator without throwing', () => {
    const partial = calculateCompoundProjection({
      initialBalance: '.',
      monthlyContribution: '1000,50',
      annualNominalRatePct: '-5',
      months: 3,
      fxRate: '',
    });

    expect(partial.points).toHaveLength(3);
    expect(partial.finalContributed).toBe('3001.50');
    expect(partial.finalBalanceUsd).toBe('3001.50');
  });
});
