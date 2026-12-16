import Transport from 'winston-transport';
import type { Prisma } from '.prisma/logs-client';
import type { LogsPrismaClient } from '../prisma/logs-client';
import { redactSensitiveData } from './redact';

export interface LogEntryRecord {
  level: string;
  context: string;
  message: string;
  metaJson?: Prisma.InputJsonValue;
  createdAt: Date;
}

export interface AsyncBatchTransportOptions extends Transport.TransportStreamOptions {
  logsPrisma: LogsPrismaClient;
  flushIntervalMs?: number;
  batchSize?: number;
  maxBufferSize?: number;
}

/**
 * Transporte Winston event-driven hacia PostgreSQL de logs.
 * Solo programa timers cuando existen logs en buffer para permitir scale-to-zero en Neon.
 */
export class AsyncBatchTransport extends Transport {
  private readonly logsPrisma: LogsPrismaClient;
  private readonly flushIntervalMs: number;
  private readonly batchSize: number;
  private readonly maxBufferSize: number;
  private buffer: LogEntryRecord[] = [];
  private timer: NodeJS.Timeout | null = null;
  private flushing = false;
  private isShutDown = false;
  private consecutiveFailures = 0;

  constructor(opts: AsyncBatchTransportOptions) {
    super(opts);
    this.logsPrisma = opts.logsPrisma;
    this.flushIntervalMs = opts.flushIntervalMs ?? 5000;
    this.batchSize = opts.batchSize ?? 50;
    this.maxBufferSize = opts.maxBufferSize ?? 1000;
  }

  public override log(info: Record<string, unknown>, callback: () => void): void {
    setImmediate(() => {
      this.emit('logged', info);
    });

    if (this.isShutDown) {
      callback();
      return;
    }

    const { level = 'info', message = '', context = 'app', timestamp: _ts, ...rest } = info;
    const sanitizedMeta = redactSensitiveData(rest);
    const hasMeta =
      sanitizedMeta !== null &&
      typeof sanitizedMeta === 'object' &&
      Object.keys(sanitizedMeta as Record<string, unknown>).length > 0;

    if (this.buffer.length >= this.maxBufferSize) {
      this.buffer.shift();
    }

    this.buffer.push({
      level: String(level).slice(0, 16),
      context: String(context).slice(0, 120),
      message: String(message),
      metaJson: hasMeta ? (sanitizedMeta as Prisma.InputJsonValue) : undefined,
      createdAt: new Date(),
    });

    if (this.buffer.length >= this.batchSize) {
      void this.flush();
    } else {
      this.scheduleFlushIfNeeded();
    }

    callback();
  }

  private scheduleFlushIfNeeded(): void {
    if (this.timer || this.isShutDown || this.buffer.length === 0) {
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.flushIntervalMs);
    this.timer.unref();
  }

  private scheduleFlushWithBackoff(): void {
    if (this.timer || this.isShutDown || this.buffer.length === 0) {
      return;
    }
    const exponent = Math.min(this.consecutiveFailures, 5);
    const delayMs = this.flushIntervalMs * Math.pow(2, exponent);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, delayMs);
    this.timer.unref();
  }

  public async flush(): Promise<void> {
    if (this.flushing || this.buffer.length === 0) {
      return;
    }

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    this.flushing = true;
    const batch = this.buffer.splice(0, this.batchSize);

    try {
      await this.logsPrisma.appLog.createMany({
        data: batch,
      });
      this.consecutiveFailures = 0;
    } catch (error) {
      this.consecutiveFailures += 1;
      const reason =
        error instanceof Error ? error.name : 'Unknown logs DB error';
      process.stderr.write(
        `[AsyncBatchTransport] Failed to persist ${batch.length} logs (${reason}, attempt ${this.consecutiveFailures})\n`,
      );
    } finally {
      this.flushing = false;
      if (this.buffer.length > 0 && !this.isShutDown) {
        if (this.consecutiveFailures > 0) {
          this.scheduleFlushWithBackoff();
        } else if (this.buffer.length >= this.batchSize) {
          void this.flush();
        } else {
          this.scheduleFlushIfNeeded();
        }
      }
    }
  }

  public override close(): void {
    this.isShutDown = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  public async shutdown(): Promise<void> {
    this.isShutDown = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    while (this.buffer.length > 0) {
      if (this.flushing) {
        await new Promise((resolve) => setTimeout(resolve, 25));
        continue;
      }
      await this.flush();
    }
  }
}
