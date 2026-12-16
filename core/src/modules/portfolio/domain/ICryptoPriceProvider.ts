export type SupportedCryptoSymbol = 'BTC' | 'ETH';

export interface ICryptoPriceProvider {
  getUsdPrices(symbols?: SupportedCryptoSymbol[]): Promise<Record<SupportedCryptoSymbol, string>>;
}
