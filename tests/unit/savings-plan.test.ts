import { describe, expect, it } from 'vitest';
import { AllocationRule, Money, SavingsPlan, ValidationError } from '@ahorroapp/core';

describe('AllocationRule & SavingsPlan State Machine', () => {
  it('enforces exact 100% rule sum and distributes without losing cents', () => {
    expect(() =>
      AllocationRule.create({
        fixedPct: '20',
        freeSpendingPct: '15',
        savingsPct: '60',
      }),
    ).toThrowError(ValidationError);

    const rule = AllocationRule.create({
      fixedPct: '20',
      freeSpendingPct: '15',
      savingsPct: '65',
      emergencyShareOfSavingsPct: '50',
      usdShareOfSavingsPct: '50',
    });

    const net = Money.from('1000001.01', 'ARS');
    const dist = rule.distribute(net);
    const totalDistributed = dist.fixed.add(dist.freeSpending).add(dist.savings);

    expect(totalDistributed.equals(net)).toBe(true);
    expect(dist.emergencyBucket.add(dist.usdBucket).equals(dist.savings)).toBe(true);
  });

  it('transitions Onboarding -> BuildingEmergencyFund -> Diversifying -> WealthGrowth and rolls back below 80%', () => {
    const rule = AllocationRule.create({
      fixedPct: '20',
      freeSpendingPct: '15',
      savingsPct: '65',
    });

    const plan = SavingsPlan.reconstitute('plan-1', {
      workspaceId: 'ws-1',
      stage: 'ONBOARDING',
      targetEmergencyMonths: 4,
      fixedExpensesReference: Money.zero('ARS'),
      rule,
    });

    plan.configure(Money.from('250000', 'ARS'), 4, rule);
    expect(plan.stage).toBe('BUILDING_EMERGENCY_FUND');
    expect(plan.getTargetEmergencyAmount().toFixed()).toBe('1000000.00');

    // Alcanza meta de 1M en liquido
    plan.evaluateProgress(Money.from('1050000', 'ARS'), Money.zero('USD'));
    expect(plan.stage).toBe('DIVERSIFYING');
    expect(plan.pullDomainEvents().map((e) => e.eventName)).toContain(
      'EmergencyFundThresholdReached',
    );

    // Suma tenencia en USD -> WealthGrowth
    plan.evaluateProgress(Money.from('1050000', 'ARS'), Money.from('500', 'USD'));
    expect(plan.stage).toBe('WEALTH_GROWTH');

    // Retiro extraordinario deja reserva bajo el 80% (800k) -> vuelve a BuildingEmergencyFund
    plan.evaluateProgress(Money.from('750000', 'ARS'), Money.from('500', 'USD'));
    expect(plan.stage).toBe('BUILDING_EMERGENCY_FUND');
  });
});
