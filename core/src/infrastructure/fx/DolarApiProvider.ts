import Decimal from 'decimal.js';
import type { FxRateDTO } from '@ahorroapp/shared';
import type { FxRateType } from '@prisma/client';
import type { AppPrismaClient } from '../prisma/client';
import type { IFxRateProvider } from './IFxRateProvider';

interface DolarApiEntry {
  casa: string;
  compra: number | string;
  venta: number | string;
  fechaActualizacion: string;
}

const CASA_MAP: Record<string, FxRateType> = {
  oficial: 'OFICIAL',
  bolsa: 'MEP',
  contadoconliqui: 'CCL',
  cripto: 'CRYPTO',
};

const CACHE_TTL_MS = 60 * 60 * 1000;
const FORCE_REFRESH_COOLDOWN_MS = 60 * 1000;
const DEFAULT_FALLBACK_RATE = '1600.000000';

export class DolarApiProvider implements IFxRateProvider {
  private readonly prisma: AppPrismaClient;
  private readonly endpoint: string;
  private inflightFetch: Promise<FxRateDTO[]> | null = null;
  private lastForceRefreshAt = 0;

  constructor(prisma: AppPrismaClient, endpoint = 'https://dolarapi.com/v1/dolares') {
    this.prisma = prisma;
    this.endpoint = endpoint;
  }

  public async getLatestRates(forceRefresh = false): Promise<FxRateDTO[]> {
    const types: FxRateType[] = ['OFICIAL', 'MEP', 'CCL', 'CRYPTO'];
    const cached = await this.readLatestPerType(types);
    const nowMs = Date.now();

    const isFresh =
      cached.length === types.length &&
      cached.every((row) => nowMs - (row.fetchedAt ?? row.observedAt).getTime() < CACHE_TTL_MS);

    if (!forceRefresh && isFresh) {
      return cached.map((row) => this.mapRow(row, nowMs));
    }

    if (forceRefresh && cached.length > 0 && nowMs - this.lastForceRefreshAt < FORCE_REFRESH_COOLDOWN_MS) {
      return cached.map((row) => this.mapRow(row, nowMs));
    }

    if (this.inflightFetch) {
      return this.inflightFetch;
    }

    this.inflightFetch = this.refreshAndPersist(types, cached, forceRefresh).finally(() => {
      this.inflightFetch = null;
    });

    return this.inflightFetch;
  }

  public async getReferenceRate(rateType: 'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO'): Promise<string> {
    const rates = await this.getLatestRates();
    const match = rates.find((r) => r.rateType === rateType);
    return match?.sellRate ?? rates[0]?.sellRate ?? DEFAULT_FALLBACK_RATE;
  }

  private async refreshAndPersist(
    types: FxRateType[],
    cached: Array<{
      rateType: FxRateType;
      buyRate: { toFixed: (d?: number) => string };
      sellRate: { toFixed: (d?: number) => string };
      observedAt: Date;
      fetchedAt?: Date;
      source: string;
    }>,
    forceRefresh: boolean,
  ): Promise<FxRateDTO[]> {
    if (forceRefresh) {
      this.lastForceRefreshAt = Date.now();
    }

    try {
      const freshRates = await this.fetchRemoteRates();
      if (freshRates.length > 0) {
        const fetchedAt = new Date();
        await this.prisma.fxRate.createMany({
          data: freshRates.map((r) => ({
            pair: 'USD_ARS',
            rateType: r.rateType,
            buyRate: r.buyRate,
            sellRate: r.sellRate,
            source: 'dolarapi',
            observedAt: r.observedAt,
            fetchedAt,
          })),
          skipDuplicates: true,
        });

        await this.prisma.fxRate.updateMany({
          where: {
            pair: 'USD_ARS',
            source: 'dolarapi',
            observedAt: { in: freshRates.map((r) => r.observedAt) },
          },
          data: { fetchedAt },
        });

        const refreshed = await this.readLatestPerType(types);
        const nowMs = Date.now();
        return refreshed.map((row) => this.mapRow(row, nowMs));
      }
    } catch {
      // Fallback a ultima cotizacion persistida o fallback explicito
    }

    const nowMs = Date.now();
    if (cached.length > 0) {
      return cached.map((row) => this.mapRow(row, nowMs));
    }

    return [
      {
        rateType: 'OFICIAL',
        buyRate: DEFAULT_FALLBACK_RATE,
        sellRate: DEFAULT_FALLBACK_RATE,
        observedAt: new Date(nowMs).toISOString(),
        source: 'fallback',
        isStale: true,
        isFallback: true,
      },
    ];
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
        if (!rateType) continue;
        const sellDec = this.parsePositiveDecimal(item.venta);
        if (!sellDec) continue;
        const buyDec = this.parsePositiveDecimal(item.compra) ?? sellDec;
        const observedAt = item.fechaActualizacion ? new Date(item.fechaActualizacion) : new Date();
        mapped.push({
          rateType,
          buyRate: buyDec.toFixed(6),
          sellRate: sellDec.toFixed(6),
          observedAt: Number.isNaN(observedAt.getTime()) ? new Date() : observedAt,
        });
      }
      return mapped;
    } finally {
      clearTimeout(timer);
    }
  }

  private parsePositiveDecimal(raw: unknown): Decimal | null {
    if (typeof raw !== 'number' && typeof raw !== 'string') return null;
    if (typeof raw === 'number' && !Number.isFinite(raw)) return null;
    try {
      const dec = new Decimal(String(raw));
      return dec.gt(0) ? dec : null;
    } catch {
      return null;
    }
  }

  private async readLatestPerType(types: FxRateType[]) {
    const rows = await Promise.all(
      types.map((rateType) =>
        this.prisma.fxRate.findFirst({
          where: { pair: 'USD_ARS', rateType },
          orderBy: [{ fetchedAt: 'desc' }, { observedAt: 'desc' }],
        }),
      ),
    );
    return rows.filter((r): r is NonNullable<typeof r> => r !== null);
  }

  private mapRow = (
    row: {
      rateType: FxRateType;
      buyRate: { toFixed: (d?: number) => string };
      sellRate: { toFixed: (d?: number) => string };
      observedAt: Date;
      fetchedAt?: Date;
      source: string;
    },
    nowMs: number,
  ): FxRateDTO => {
    const refTime = (row.fetchedAt ?? row.observedAt).getTime();
    return {
      rateType: row.rateType,
      buyRate: row.buyRate.toFixed(6),
      sellRate: row.sellRate.toFixed(6),
      observedAt: row.observedAt.toISOString(),
      source: row.source,
      isStale: nowMs - refTime >= CACHE_TTL_MS,
      isFallback: false,
    };
  };
}
