import winston from 'winston';
import type { LogsPrismaClient } from '../prisma/logs-client';
import { AsyncBatchTransport } from './AsyncBatchTransport';
import { redactSensitiveData } from './redact';

export interface LoggerConfig {
  level: string;
  console: boolean;
  logToDb: boolean;
  logsPrisma?: LogsPrismaClient;
  flushIntervalMs?: number;
  batchSize?: number;
}

export interface ILogger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  debug(message: string, meta?: Record<string, unknown>): void;
}

export interface AppLogger {
  logger: winston.Logger;
  shutdown: () => Promise<void>;
}

const redactFormat = winston.format((info) => {
  return redactSensitiveData(info) as winston.Logform.TransformableInfo;
});

export function createAppLogger(config: LoggerConfig): AppLogger {
  const transports: winston.transport[] = [];
  let dbTransport: AsyncBatchTransport | null = null;

  if (config.console) {
    transports.push(
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.timestamp(),
          redactFormat(),
          winston.format.json(),
        ),
      }),
    );
  }

  if (config.logToDb && config.logsPrisma) {
    dbTransport = new AsyncBatchTransport({
      logsPrisma: config.logsPrisma,
      flushIntervalMs: config.flushIntervalMs,
      batchSize: config.batchSize,
    });
    transports.push(dbTransport);
  }

  if (transports.length === 0) {
    transports.push(new winston.transports.Console({ silent: true }));
  }

  const logger = winston.createLogger({
    level: config.level,
    format: winston.format.combine(winston.format.timestamp(), redactFormat()),
    transports,
  });

  return {
    logger,
    shutdown: async () => {
      if (dbTransport) {
        await dbTransport.shutdown();
      }
      logger.close();
    },
  };
}
