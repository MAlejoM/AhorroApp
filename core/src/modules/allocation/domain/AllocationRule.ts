import Decimal from 'decimal.js';
import { Money } from '../../../shared-kernel/Money';
import { ValidationError } from '../../../shared-kernel/Errors';
import { ValueObject } from '../../../shared-kernel/ValueObject';

export interface AllocationRuleProps extends Record<string, unknown> {
  fixedPct: string;
  freeSpendingPct: string;
  savingsPct: string;
  emergencyShareOfSavingsPct: string;
  usdShareOfSavingsPct: string;
}

export interface AllocationResult {
  fixed: Money;
  freeSpending: Money;
  savings: Money;
  emergencyBucket: Money;
  usdBucket: Money;
}

export class AllocationRule extends ValueObject<AllocationRuleProps> {
  private constructor(props: AllocationRuleProps) {
    super(props);
  }

  public static create(input: {
    fixedPct: string | number;
    freeSpendingPct: string | number;
    savingsPct: string | number;
    emergencyShareOfSavingsPct?: string | number;
    usdShareOfSavingsPct?: string | number;
  }): AllocationRule {
    const fixed = AllocationRule.parsePct(input.fixedPct, 'fixedPct');
    const free = AllocationRule.parsePct(input.freeSpendingPct, 'freeSpendingPct');
    const savings = AllocationRule.parsePct(input.savingsPct, 'savingsPct');

    if (!fixed.plus(free).plus(savings).equals(100)) {
      throw new ValidationError(
        'La suma de porcentajes (Fijos + Presupuesto Libre + Ahorro) debe ser exactamente 100%',
        'ALLOCATION_RULE_SUM_INVALID',
      );
    }

    const emergencyShare = AllocationRule.parsePct(
      input.emergencyShareOfSavingsPct ?? '100',
      'emergencyShareOfSavingsPct',
    );
    const usdShare = AllocationRule.parsePct(
      input.usdShareOfSavingsPct ?? '0',
      'usdShareOfSavingsPct',
    );

    if (!emergencyShare.plus(usdShare).equals(100)) {
      throw new ValidationError(
        'La distribucion interna del ahorro (Colchon + USD) debe sumar exactamente 100%',
        'SAVINGS_SPLIT_INVALID',
      );
    }

    return new AllocationRule({
      fixedPct: fixed.toFixed(2),
      freeSpendingPct: free.toFixed(2),
      savingsPct: savings.toFixed(2),
      emergencyShareOfSavingsPct: emergencyShare.toFixed(2),
      usdShareOfSavingsPct: usdShare.toFixed(2),
    });
  }

  private static parsePct(raw: string | number, field: string): Decimal {
    try {
      const d = new Decimal(raw);
      if (!d.isFinite() || d.isNegative() || d.gt(100)) {
        throw new ValidationError(`Porcentaje invalido en ${field}`, 'INVALID_PERCENTAGE');
      }
      return d;
    } catch (error) {
      if (error instanceof ValidationError) throw error;
      throw new ValidationError(`Porcentaje invalido en ${field}`, 'INVALID_PERCENTAGE');
    }
  }

  public get fixedPct(): string {
    return this.props.fixedPct;
  }
  public get freeSpendingPct(): string {
    return this.props.freeSpendingPct;
  }
  public get savingsPct(): string {
    return this.props.savingsPct;
  }
  public get emergencyShareOfSavingsPct(): string {
    return this.props.emergencyShareOfSavingsPct;
  }
  public get usdShareOfSavingsPct(): string {
    return this.props.usdShareOfSavingsPct;
  }

  public distribute(netIncome: Money): AllocationResult {
    const fixed = netIncome.percentage(this.props.fixedPct);
    const freeSpending = netIncome.percentage(this.props.freeSpendingPct);
    // Asignamos el residuo de centavos al bloque ahorro para preservar suma exacta
    const savings = netIncome.subtract(fixed).subtract(freeSpending);
    const emergencyBucket = savings.percentage(this.props.emergencyShareOfSavingsPct);
    const usdBucket = savings.subtract(emergencyBucket);

    return {
      fixed,
      freeSpending,
      savings,
      emergencyBucket,
      usdBucket,
    };
  }
}
