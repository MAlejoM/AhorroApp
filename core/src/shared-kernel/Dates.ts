import { ValidationError } from './Errors';

export const BUSINESS_TZ = 'America/Argentina/Buenos_Aires';
const ARGENTINA_UTC_OFFSET_MS = -3 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function nowUtc(): Date {
  return new Date();
}

function toShiftedArgentinaDate(date: Date): Date {
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError('Fecha invalida', 'INVALID_DATE');
  }
  return new Date(date.getTime() + ARGENTINA_UTC_OFFSET_MS);
}

/**
 * Devuelve la fecha calendario YYYY-MM-DD en America/Argentina/Buenos_Aires (UTC-3 fijo).
 */
export function toArgentinaDateKey(date: Date): string {
  const shifted = toShiftedArgentinaDate(date);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Retorna el instante UTC correspondiente a las 00:00:00.000 de Argentina para el dia dado.
 */
export function startOfArgentinaDayUtc(date: Date): Date {
  const shifted = toShiftedArgentinaDate(date);
  const utcMidnightShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return new Date(utcMidnightShifted - ARGENTINA_UTC_OFFSET_MS);
}

/**
 * Retorna el instante UTC correspondiente al primer instante del mes en Argentina (month 1..12).
 */
export function startOfArgentinaMonthUtc(year: number, month: number): Date {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new ValidationError('Anio o mes invalido', 'INVALID_MONTH');
  }
  return new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0) - ARGENTINA_UTC_OFFSET_MS);
}

/**
 * Retorna el instante UTC correspondiente al ultimo milisegundo del mes en Argentina (month 1..12).
 */
export function endOfArgentinaMonthUtc(year: number, month: number): Date {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new ValidationError('Anio o mes invalido', 'INVALID_MONTH');
  }
  const nextMonthStartUtc = Date.UTC(year, month, 1, 0, 0, 0, 0) - ARGENTINA_UTC_OFFSET_MS;
  return new Date(nextMonthStartUtc - 1);
}

/**
 * Parsea una fecha recibida desde cliente:
 * - Si viene como YYYY-MM-DD (sin hora), la interpreta al mediodia de Argentina (12:00-03:00)
 *   para evitar corrimientos al dia/mes anterior por UTC-3.
 * - Si viene como ISO completo, valida que sea una fecha valida.
 */
export function parseArgentinaInputDate(raw: string): Date {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [yStr, mStr, dStr] = trimmed.split('-');
    const year = Number.parseInt(yStr ?? '0', 10);
    const month = Number.parseInt(mStr ?? '0', 10);
    const day = Number.parseInt(dStr ?? '0', 10);
    const parsed = new Date(Date.UTC(year, month - 1, day, 15, 0, 0, 0));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new ValidationError('Fecha calendario invalida', 'INVALID_DATE');
    }
    return parsed;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError('Fecha invalida', 'INVALID_DATE');
  }
  return parsed;
}

/**
 * Calcula la cantidad entera de dias calendario en Argentina entre dos instantes.
 */
export function daysBetweenArgentinaDates(from: Date, to: Date): number {
  const startFrom = startOfArgentinaDayUtc(from).getTime();
  const startTo = startOfArgentinaDayUtc(to).getTime();
  return Math.round((startTo - startFrom) / MS_PER_DAY);
}
