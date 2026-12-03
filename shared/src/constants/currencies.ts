import * as v from 'valibot';

export const SUPPORTED_CURRENCIES = ['ARS', 'USD', 'USDT', 'BTC', 'ETH'] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const CurrencyCodeSchema = v.picklist(SUPPORTED_CURRENCIES);

export const CURRENCY_SCALES: Record<CurrencyCode, number> = {
  ARS: 2,
  USD: 2,
  USDT: 6,
  BTC: 8,
  ETH: 8,
};

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  ARS: 'Peso Argentino',
  USD: 'Dolar Estadounidense',
  USDT: 'Tether USD',
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
};
