import { describe, expect, it, vi } from 'vitest';
import { AsyncBatchTransport, type LogsPrismaClient } from '@ahorroapp/core';

describe('AsyncBatchTransport (event-driven for Neon)', () => {
  it('flushes buffered logs on batchSize and redacts sensitive fields', async () => {
    const createMany = vi.fn().mockResolvedValue({ count: 2 });
    const fakeLogsPrisma = {
      appLog: { createMany },
    } as unknown as LogsPrismaClient;

    const transport = new AsyncBatchTransport({
      logsPrisma: fakeLogsPrisma,
      batchSize: 2,
      flushIntervalMs: 5000,
    });

    await new Promise<void>((resolve) => {
      transport.log({ level: 'info', message: 'first', context: 'test', password: 'secret' }, () => {});
      transport.log({ level: 'info', message: 'second', context: 'test', apiSecret: 'top' }, () => {
        resolve();
      });
    });

    await transport.shutdown();

    expect(createMany).toHaveBeenCalledTimes(1);
    const callArg = createMany.mock.calls[0]?.[0] as {
      data: Array<{ message: string; metaJson?: Record<string, unknown> }>;
    };
    expect(callArg.data).toHaveLength(2);
    expect(callArg.data[0]?.metaJson?.password).toBe('[REDACTED]');
    expect(callArg.data[1]?.metaJson?.apiSecret).toBe('[REDACTED]');
  });

  it('does not query database when buffer is empty on shutdown', async () => {
    const createMany = vi.fn().mockResolvedValue({ count: 0 });
    const fakeLogsPrisma = {
      appLog: { createMany },
    } as unknown as LogsPrismaClient;

    const transport = new AsyncBatchTransport({
      logsPrisma: fakeLogsPrisma,
      batchSize: 50,
      flushIntervalMs: 5000,
    });

    await transport.shutdown();
    expect(createMany).not.toHaveBeenCalled();
  });
});
