import Decimal from 'decimal.js';
import { CURRENCY_SCALES, CurrencyCode, SUPPORTED_CURRENCIES } from '@ahorroapp/shared';
import { DomainError, ValidationError } from './Errors';

export type RoundingStrategy = 'HALF_UP' | 'HALF_EVEN';

const ROUNDING_MODE_MAP: Record<RoundingStrategy, Decimal.Rounding> = {
  HALF_UP: Decimal.ROUND_HALF_UP,
  HALF_EVEN: Decimal.ROUND_HALF_EVEN,
};

/**
 * Value Object inmutable para operaciones monetarias exactas sin aritmetica float.
 */
export class Money {
  private readonly value: Decimal;
  public readonly currency: CurrencyCode;

  private constructor(value: Decimal, currency: CurrencyCode) {
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
      throw new ValidationError(`Moneda no soportada: ${currency}`, 'UNSUPPORTED_CURRENCY');
    }
    if (!value.isFinite()) {
      throw new ValidationError('El monto monetario debe ser un numero finito', 'INVALID_MONEY_AMOUNT');
    }
    this.value = value.isZero() ? new Decimal(0) : value;
    this.currency = currency;
  }

  private static parseFiniteDecimal(
    raw: string | number | Decimal,
    errorMessage: string,
    errorCode: string,
  ): Decimal {
    try {
      const parsed = new Decimal(raw);
      if (!parsed.isFinite()) {
        throw new ValidationError(errorMessage, errorCode);
      }
      return parsed;
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }
      throw new ValidationError(errorMessage, errorCode);
    }
  }

  public static from(amount: string | number | Decimal, currency: CurrencyCode): Money {
    const decimalValue = Money.parseFiniteDecimal(
      amount,
      `Monto invalido: ${String(amount)}`,
      'INVALID_MONEY_AMOUNT',
    );
    return new Money(decimalValue, currency);
  }

  public static zero(currency: CurrencyCode): Money {
    return new Money(new Decimal(0), currency);
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new DomainError(
        `No se pueden operar monedas distintas sin conversion explicita: ${this.currency} vs ${other.currency}`,
        'CURRENCY_MISMATCH',
      );
    }
  }

  public add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.value.plus(other.value), this.currency);
  }

  public subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.value.minus(other.value), this.currency);
  }

  public multiply(factor: string | number | Decimal): Money {
    const decimalFactor = Money.parseFiniteDecimal(
      factor,
      'El factor multiplicador debe ser un numero finito valido',
      'INVALID_FACTOR',
    );
    return new Money(this.value.times(decimalFactor), this.currency);
  }

  public percentage(percent: string | number | Decimal, strategy: RoundingStrategy = 'HALF_UP'): Money {
    const pct = Money.parseFiniteDecimal(
      percent,
      'El porcentaje debe ser un numero finito valido',
      'INVALID_PERCENTAGE',
    );
    if (pct.isNegative()) {
      throw new ValidationError('El porcentaje debe ser finito y no negativo', 'INVALID_PERCENTAGE');
    }
    const raw = this.value.times(pct).dividedBy(100);
    return new Money(raw, this.currency).round(strategy);
  }

  public convert(
    rate: string | number | Decimal,
    targetCurrency: CurrencyCode,
    direction: 'MULTIPLY' | 'DIVIDE' = 'MULTIPLY',
    strategy: RoundingStrategy = 'HALF_UP',
  ): Money {
    const fx = Money.parseFiniteDecimal(
      rate,
      'El tipo de cambio debe ser un numero finito mayor a cero',
      'INVALID_FX_RATE',
    );
    if (fx.lte(0)) {
      throw new ValidationError('El tipo de cambio debe ser mayor a cero', 'INVALID_FX_RATE');
    }
    const converted = direction === 'MULTIPLY' ? this.value.times(fx) : this.value.dividedBy(fx);
    return new Money(converted, targetCurrency).round(strategy);
  }

  public round(strategy: RoundingStrategy = 'HALF_UP', customScale?: number): Money {
    const scale = customScale ?? CURRENCY_SCALES[this.currency];
    const mode = ROUNDING_MODE_MAP[strategy];
    return new Money(this.value.toDecimalPlaces(scale, mode), this.currency);
  }

  public isZero(): boolean {
    return this.value.isZero();
  }

  public isNegative(): boolean {
    return this.value.isNegative() && !this.value.isZero();
  }

  public isPositive(): boolean {
    return this.value.gt(0);
  }

  public gte(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.value.gte(other.value);
  }

  public equals(other: Money): boolean {
    return this.currency === other.currency && this.value.equals(other.value);
  }

  public toFixed(strategy: RoundingStrategy = 'HALF_UP'): string {
    const scale = CURRENCY_SCALES[this.currency];
    return this.value.toDecimalPlaces(scale, ROUNDING_MODE_MAP[strategy]).toFixed(scale);
  }

  public toDecimalString(): string {
    return this.value.toString();
  }

  public toDecimal(): Decimal {
    return this.value;
  }

  public toJSON(): { amount: string; currency: CurrencyCode } {
    return {
      amount: this.toFixed(),
      currency: this.currency,
    };
  }
}
