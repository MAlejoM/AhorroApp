import type { FxRateDTO } from '@ahorroapp/shared';
import type { FxRateType } from '@prisma/client';
import type { AppPrismaClient } from '../prisma/client';
import type { IFxRateProvider } from './IFxRateProvider';

interface DolarApiEntry {
  casa: string;
  compra: number;
  venta: number;
  fechaActualizacion: string;
}

const CASA_MAP: Record<string, FxRateType> = {
  oficial: 'OFICIAL',
  bolsa: 'MEP',
  contadoconliqui: 'CCL',
  cripto: 'CRYPTO',
};

const CACHE_TTL_MS = 60 * 60 * 1000;
const DEFAULT_FALLBACK_RATE = '1600.000000';

export class DolarApiProvider implements IFxRateProvider {
  private readonly prisma: AppPrismaClient;
  private readonly endpoint: string;

  constructor(prisma: AppPrismaClient, endpoint = 'https://dolarapi.com/v1/dolares') {
    this.prisma = prisma;
    this.endpoint = endpoint;
  }

  public async getLatestRates(forceRefresh = false): Promise<FxRateDTO[]> {
    const types: FxRateType[] = ['OFICIAL', 'MEP', 'CCL', 'CRYPTO'];
    const cached = await this.readLatestPerType(types);

    const isFresh =
      !forceRefresh &&
      cached.length > 0 &&
      cached.every((row) => Date.now() - row.observedAt.getTime() < CACHE_TTL_MS);

    if (isFresh) {
      return cached.map(this.mapRow);
    }

    try {
      const freshRates = await this.fetchRemoteRates();
      if (freshRates.length > 0) {
        await this.prisma.fxRate.createMany({
          data: freshRates.map((r) => ({
            pair: 'USD_ARS',
            rateType: r.rateType,
            buyRate: r.buyRate,
            sellRate: r.sellRate,
            source: 'dolarapi',
            observedAt: r.observedAt,
          })),
        });
        const refreshed = await this.readLatestPerType(types);
        return refreshed.map(this.mapRow);
      }
    } catch {
      // Fallback silencioso a la ultima cotizacion persistida en Postgres
    }

    return cached.map(this.mapRow);
  }

  public async getReferenceRate(rateType: 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO'): Promise<string> {
    const rates = await this.getLatestRates();
    const match = rates.find((r) => r.rateType === rateType);
    return match?.sellRate ?? rates[0]?.sellRate ?? DEFAULT_FALLBACK_RATE;
  }

  private async fetchRemoteRates(): Promise<
    Array<{ rateType: FxRateType; buyRate: string; sellRate: string; observedAt: Date }>
  > {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(this.endpoint, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const data = (await res.json()) as DolarApiEntry[];
      const mapped: Array<{ rateType: FxRateType; buyRate: string; sellRate: string; observedAt: Date }> = [];

      for (const item of data) {
        const rateType = CASA_MAP[item.casa];
        if (!rateType || typeof item.venta !== 'number' || item.venta <= 0) continue;
        const buy = typeof item.compra === 'number' && item.compra > 0 ? item.compra : item.venta;
        const observedAt = item.fechaActualizacion ? new Date(item.fechaActualizacion) : new Date();
        mapped.push({
          rateType,
          buyRate: buy.toFixed(6),
          sellRate: item.venta.toFixed(6),
          observedAt: Number.isNaN(observedAt.getTime()) ? new Date() : observedAt,
        });
      }
      return mapped;
    } finally {
      clearTimeout(timer);
    }
  }

  private async readLatestPerType(types: FxRateType[]) {
    const rows = await Promise.all(
      types.map((rateType) =>
        this.prisma.fxRate.findFirst({
          where: { pair: 'USD_ARS', rateType },
          orderBy: { observedAt: 'desc' },
        }),
      ),
    );
    return rows.filter((r): r is NonNullable<typeof r> => r !== null);
  }

  private mapRow = (row: {
    rateType: FxRateType;
    buyRate: { toFixed: (d?: number) => string };
    sellRate: { toFixed: (d?: number) => string };
    observedAt: Date;
    source: string;
  }): FxRateDTO => ({
    rateType: row.rateType,
    buyRate: row.buyRate.toFixed(2),
    sellRate: row.sellRate.toFixed(2),
    observedAt: row.observedAt.toISOString(),
    source: row.source,
  });
}
