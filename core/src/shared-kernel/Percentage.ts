import Decimal from 'decimal.js';
import { ValidationError } from './Errors';
import { ValueObject } from './ValueObject';

export interface PercentageProps extends Record<string, unknown> {
  value: string;
}

export class Percentage extends ValueObject<PercentageProps> {
  private constructor(props: PercentageProps) {
    super(props);
  }

  public static from(raw: string | Decimal, field = 'percentage'): Percentage {
    try {
      const dec = new Decimal(raw);
      if (!dec.isFinite() || dec.isNegative() || dec.gt(100)) {
        throw new ValidationError(`Porcentaje invalido en ${field}`, 'INVALID_PERCENTAGE');
      }
      return new Percentage({ value: dec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2) });
    } catch (error) {
      if (error instanceof ValidationError) throw error;
      throw new ValidationError(`Porcentaje invalido en ${field}`, 'INVALID_PERCENTAGE');
    }
  }

  public get value(): string {
    return this.props.value;
  }

  public toDecimal(): Decimal {
    return new Decimal(this.props.value);
  }
}
