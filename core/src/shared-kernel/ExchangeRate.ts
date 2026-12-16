import Decimal from 'decimal.js';
import { ValidationError } from './Errors';
import { ValueObject } from './ValueObject';

export type FxKind = 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO' | 'MANUAL';

export interface ExchangeRateProps extends Record<string, unknown> {
  pair: string;
  rateType: FxKind;
  rate: string;
}

export class ExchangeRate extends ValueObject<ExchangeRateProps> {
  private constructor(props: ExchangeRateProps) {
    super(props);
  }

  public static from(rawRate: string | Decimal, rateType: FxKind = 'MEP', pair = 'USD_ARS'): ExchangeRate {
    try {
      const dec = new Decimal(rawRate);
      if (!dec.isFinite() || dec.lte(0)) {
        throw new ValidationError('El tipo de cambio debe ser mayor a cero', 'INVALID_FX_RATE');
      }
      return new ExchangeRate({
        pair,
        rateType,
        rate: dec.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6),
      });
    } catch (error) {
      if (error instanceof ValidationError) throw error;
      throw new ValidationError('Tipo de cambio invalido', 'INVALID_FX_RATE');
    }
  }

  public get pair(): string {
    return this.props.pair;
  }

  public get rateType(): FxKind {
    return this.props.rateType;
  }

  public get rate(): string {
    return this.props.rate;
  }

  public toDecimal(): Decimal {
    return new Decimal(this.props.rate);
  }
}
