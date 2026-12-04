import { describe, expect, it } from 'vitest';
import { calculateHourlyPoolIncome, ValidationError } from '@ahorroapp/core';

describe('HourlyPoolCalculator (esquema real 133h / 1.5% / 10%)', () => {
  const projects = [
    { name: 'Proyecto 17', hourlyRateUsd: '17', fixedTeamHours: '33' },
    { name: 'Proyecto 18', hourlyRateUsd: '18', fixedTeamHours: '40' },
    { name: 'Proyecto 20', hourlyRateUsd: '20', fixedTeamHours: '20' },
    { name: 'Proyecto 25', hourlyRateUsd: '25', fixedTeamHours: '40' },
  ];

  it('computes exact pool average, commission, 10% reinvestment and ARS take-home for 35h, 37.5h, 40h', () => {
    const base35 = calculateHourlyPoolIncome({
      projects,
      personalHoursWorked: '35',
      salesCommissionPct: '1.5',
      companyReinvestmentPct: '10',
      fxRateToArs: '1618',
    });

    expect(base35.teamTotalHours).toBe('133.00');
    expect(base35.teamGrossUsd.toFixed()).toBe('2681.00');
    expect(base35.weightedHourlyGrossUsd).toBe('20.16');
    expect(base35.weightedHourlyPostCommissionUsd).toBe('19.86');
    expect(base35.companyReinvestmentUsd.toFixed()).toBe('69.49');
    expect(base35.netTakeHomeUsd.toFixed()).toBe('625.45');
    expect(base35.netTakeHomeArs.toFixed()).toBe('1011978.10');

    const mid375 = calculateHourlyPoolIncome({
      projects,
      personalHoursWorked: '37.5',
      salesCommissionPct: '1.5',
      companyReinvestmentPct: '10',
      fxRateToArs: '1618',
    });
    expect(mid375.netTakeHomeUsd.toFixed()).toBe('670.12');
  });

  it('rejects empty pools or invalid hours', () => {
    expect(() =>
      calculateHourlyPoolIncome({
        projects: [],
        personalHoursWorked: '35',
        salesCommissionPct: '1.5',
        companyReinvestmentPct: '10',
        fxRateToArs: '1618',
      }),
    ).toThrowError(ValidationError);
  });
});
