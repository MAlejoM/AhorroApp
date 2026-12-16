import Decimal from 'decimal.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DolarApiProvider, type AppPrismaClient } from '@ahorroapp/core';

describe('DolarApiProvider cache & single-flight behavior', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('treats cache as fresh based on fetchedAt even when upstream observedAt is from weekend', async () => {
    const weekendObservedAt = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const recentFetchedAt = new Date(Date.now() - 10 * 60 * 1000);

    const cachedRows = ['OFICIAL', 'MEP', 'CCL', 'CRYPTO'].map((rateType) => ({
      rateType,
      buyRate: new Decimal('1580.123456'),
      sellRate: new Decimal('1600.654321'),
      observedAt: weekendObservedAt,
      fetchedAt: recentFetchedAt,
      source: 'dolarapi',
    }));

    const prismaMock = {
      fxRate: {
        findFirst: vi.fn().mockImplementation(({ where }) =>
          Promise.resolve(cachedRows.find((r) => r.rateType === where.rateType) ?? null),
        ),
        createMany: vi.fn(),
        updateMany: vi.fn(),
      },
    } as unknown as AppPrismaClient;

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const provider = new DolarApiProvider(prismaMock);

    const rates = await provider.getLatestRates();
    expect(rates).toHaveLength(4);
    expect(rates[0]?.isStale).toBe(false);
    expect(rates[0]?.sellRate).toBe('1600.654321');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(prismaMock.fxRate.createMany).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent fetches (single-flight) and preserves 6-decimal precision', async () => {
    const staleDate = new Date(Date.now() - 2 * 60 * 60 * 1000);
    let currentRows: Array<{
      rateType: string;
      buyRate: Decimal;
      sellRate: Decimal;
      observedAt: Date;
      fetchedAt: Date;
      source: string;
    }> = [];

    const prismaMock = {
      fxRate: {
        findFirst: vi.fn().mockImplementation(({ where }) =>
          Promise.resolve(currentRows.find((r) => r.rateType === where.rateType) ?? null),
        ),
        createMany: vi.fn().mockImplementation(({ data }) => {
          currentRows = data.map((d: typeof data[number]) => ({
            rateType: d.rateType,
            buyRate: new Decimal(d.buyRate),
            sellRate: new Decimal(d.sellRate),
            observedAt: d.observedAt,
            fetchedAt: d.fetchedAt,
            source: d.source,
          }));
          return Promise.resolve({ count: data.length });
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 4 }),
      },
    } as unknown as AppPrismaClient;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [
        { casa: 'oficial', compra: 1400.1234, venta: 1450.987654, fechaActualizacion: staleDate.toISOString() },
        { casa: 'bolsa', compra: 1590.5, venta: 1618.25, fechaActualizacion: staleDate.toISOString() },
        { casa: 'contadoconliqui', compra: 1600, venta: 1630, fechaActualizacion: staleDate.toISOString() },
        { casa: 'cripto', compra: 1610, venta: 1640, fechaActualizacion: staleDate.toISOString() },
      ],
    } as unknown as Response);

    const provider = new DolarApiProvider(prismaMock);

    const [r1, r2, r3] = await Promise.all([
      provider.getReferenceRate('MEP'),
      provider.getReferenceRate('OFICIAL'),
      provider.getLatestRates(),
    ]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(prismaMock.fxRate.createMany).toHaveBeenCalledTimes(1);
    expect(r1).toBe('1618.250000');
    expect(r2).toBe('1450.987654');
    expect(r3).toHaveLength(4);
  });
});
