import { describe, expect, it } from 'vitest';
import { DomainError, Money, ValidationError } from '@ahorroapp/core';

describe('Money Value Object', () => {
  it('avoids floating point errors on 0.1 + 0.2', () => {
    const a = Money.from('0.1', 'USD');
    const b = Money.from('0.2', 'USD');
    const sum = a.add(b);

    expect(sum.toFixed()).toBe('0.30');
    expect(sum.equals(Money.from('0.30', 'USD'))).toBe(true);
  });

  it('rejects adding or subtracting different currencies', () => {
    const ars = Money.from('1000', 'ARS');
    const usd = Money.from('10', 'USD');

    expect(() => ars.add(usd)).toThrowError(DomainError);
    expect(() => ars.subtract(usd)).toThrowError(DomainError);
  });

  it('computes percentages and preserves immutability', () => {
    const netIncome = Money.from('1012450', 'ARS');
    const savings = netIncome.percentage(65);
    const fixed = netIncome.percentage(20);
    const free = netIncome.percentage(15);

    expect(savings.toFixed()).toBe('658092.50');
    expect(fixed.toFixed()).toBe('202490.00');
    expect(free.toFixed()).toBe('151867.50');
    expect(netIncome.toFixed()).toBe('1012450.00');
  });

  it('converts currencies explicitly with ExchangeRate', () => {
    const usd = Money.from('625.74', 'USD');
    const ars = usd.convert('1618', 'ARS', 'MULTIPLY');

    expect(ars.currency).toBe('ARS');
    expect(ars.toFixed()).toBe('1012447.32');
  });

  it('supports 8 decimals for BTC and rejects invalid amounts', () => {
    const btc = Money.from('0.00012345', 'BTC');
    expect(btc.toFixed()).toBe('0.00012345');

    expect(() => Money.from(Number.NaN, 'ARS')).toThrowError(ValidationError);
    expect(() => Money.from(Number.POSITIVE_INFINITY, 'ARS')).toThrowError(ValidationError);
    expect(() => Money.from('abc', 'ARS')).toThrowError(ValidationError);
    expect(() => Money.from('100', 'ARS').multiply('abc')).toThrowError(ValidationError);
    expect(() => Money.from('100', 'ARS').percentage('abc')).toThrowError(ValidationError);
    expect(() => Money.from('100', 'ARS').convert('abc', 'USD')).toThrowError(ValidationError);
    expect(() => Money.from('100', 'ARS').convert('0', 'USD')).toThrowError(ValidationError);
  });

  it('normalizes negative zero to positive zero', () => {
    const negZero = Money.from('-0', 'ARS');
    expect(negZero.toFixed()).toBe('0.00');
    expect(negZero.equals(Money.zero('ARS'))).toBe(true);
  });
});
