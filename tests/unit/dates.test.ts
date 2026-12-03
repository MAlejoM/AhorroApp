import { describe, expect, it } from 'vitest';
import {
  daysBetweenArgentinaDates,
  endOfArgentinaMonthUtc,
  startOfArgentinaDayUtc,
  startOfArgentinaMonthUtc,
  toArgentinaDateKey,
  ValidationError,
} from '@ahorroapp/core';

describe('Dates helper (America/Argentina/Buenos_Aires)', () => {
  it('maps UTC timestamps near midnight to the correct Argentina calendar day', () => {
    // 2026-12-04T01:30:00Z es 2026-12-03T22:30:00-03:00 en Argentina
    const lateNightAr = new Date('2026-12-04T01:30:00.000Z');
    // 2026-12-04T03:00:00Z es 2026-12-04T00:00:00-03:00 en Argentina
    const midnightAr = new Date('2026-12-04T03:00:00.000Z');

    expect(toArgentinaDateKey(lateNightAr)).toBe('2026-12-03');
    expect(toArgentinaDateKey(midnightAr)).toBe('2026-12-04');
  });

  it('calculates exact Argentina day boundaries and day deltas', () => {
    const day1 = new Date('2026-02-28T23:59:00-03:00');
    const day2 = new Date('2026-03-02T00:01:00-03:00');

    expect(startOfArgentinaDayUtc(day1).toISOString()).toBe('2026-02-28T03:00:00.000Z');
    expect(daysBetweenArgentinaDates(day1, day2)).toBe(2);
  });

  it('calculates start and end of month in UTC-3 including leap years', () => {
    const startFebLeap = startOfArgentinaMonthUtc(2024, 2);
    const endFebLeap = endOfArgentinaMonthUtc(2024, 2);

    expect(startFebLeap.toISOString()).toBe('2024-02-01T03:00:00.000Z');
    expect(toArgentinaDateKey(endFebLeap)).toBe('2024-02-29');
    expect(endFebLeap.toISOString()).toBe('2024-03-01T02:59:59.999Z');
  });

  it('throws ValidationError for invalid dates or months', () => {
    expect(() => toArgentinaDateKey(new Date('invalid'))).toThrowError(ValidationError);
    expect(() => startOfArgentinaMonthUtc(2026, 13)).toThrowError(ValidationError);
  });
});
