import Decimal from 'decimal.js';
import type {
  ICryptoPriceProvider,
  SupportedCryptoSymbol,
} from '../../modules/portfolio/domain/ICryptoPriceProvider';

const CACHE_TTL_MS = 60 * 60 * 1000;
const COINGECKO_SIMPLE_PRICE_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd';

interface CoinGeckoPriceResponse {
  bitcoin?: { usd?: number };
  ethereum?: { usd?: number };
}

export class CoinGeckoCryptoPriceProvider implements ICryptoPriceProvider {
  private readonly endpoint: string;
  private cachedPrices: Record<SupportedCryptoSymbol, string> = { BTC: '0', ETH: '0' };
  private cachedAtMs = 0;
  private inflightFetch: Promise<Record<SupportedCryptoSymbol, string>> | null = null;

  constructor(endpoint = COINGECKO_SIMPLE_PRICE_URL) {
    this.endpoint = endpoint;
  }

  public async getUsdPrices(): Promise<Record<SupportedCryptoSymbol, string>> {
    const now = Date.now();
    if (
      this.cachedAtMs > 0 &&
      now - this.cachedAtMs < CACHE_TTL_MS &&
      (this.cachedPrices.BTC !== '0' || this.cachedPrices.ETH !== '0')
    ) {
      return { ...this.cachedPrices };
    }

    if (this.inflightFetch) {
      return this.inflightFetch;
    }

    this.inflightFetch = this.fetchRemotePrices().finally(() => {
      this.inflightFetch = null;
    });
    return this.inflightFetch;
  }

  private async fetchRemotePrices(): Promise<Record<SupportedCryptoSymbol, string>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(this.endpoint, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { ...this.cachedPrices };
      }

      const body = (await res.json()) as CoinGeckoPriceResponse;
      const btc = this.toPriceString(body.bitcoin?.usd);
      const eth = this.toPriceString(body.ethereum?.usd);

      if (btc !== '0' || eth !== '0') {
        this.cachedPrices = {
          BTC: btc !== '0' ? btc : this.cachedPrices.BTC,
          ETH: eth !== '0' ? eth : this.cachedPrices.ETH,
        };
        this.cachedAtMs = Date.now();
      }
      return { ...this.cachedPrices };
    } catch {
      return { ...this.cachedPrices };
    } finally {
      clearTimeout(timer);
    }
  }

  private toPriceString(raw: unknown): string {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
      return '0';
    }
    return new Decimal(String(raw)).toFixed(2);
  }
}
