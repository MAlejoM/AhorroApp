import { createPrismaClient, type AppPrismaClient } from '../prisma/client';
import { createLogsPrismaClient, type LogsPrismaClient } from '../prisma/logs-client';
import { AesGcmSecretCipher } from '../security/AesGcmSecretCipher';
import type { ISecretCipher } from '../security/ISecretCipher';
import { createAppLogger, type AppLogger } from '../logger/logger';
import { PrismaHealthChecker, type IHealthChecker } from '../health/HealthChecker';

export interface ContainerConfig {
  databaseUrl: string;
  logsDatabaseUrl: string;
  masterEncryptionKey: string;
  logLevel: string;
  logConsole: boolean;
  logToDb: boolean;
  logsFlushIntervalMs: number;
  logsBatchSize: number;
  version?: string;
}

export interface CoreContainer {
  prisma: AppPrismaClient;
  logsPrisma: LogsPrismaClient;
  secretCipher: ISecretCipher;
  appLogger: AppLogger;
  healthChecker: IHealthChecker;
  dispose: () => Promise<void>;
}

export function createContainer(config: ContainerConfig): CoreContainer {
  const prisma = createPrismaClient(config.databaseUrl);
  const logsPrisma = createLogsPrismaClient(config.logsDatabaseUrl);
  const secretCipher = new AesGcmSecretCipher(config.masterEncryptionKey);
  const appLogger = createAppLogger({
    level: config.logLevel,
    console: config.logConsole,
    logToDb: config.logToDb,
    logsPrisma,
    flushIntervalMs: config.logsFlushIntervalMs,
    batchSize: config.logsBatchSize,
  });
  const healthChecker = new PrismaHealthChecker(prisma, logsPrisma, config.version ?? '0.1.0');

  return {
    prisma,
    logsPrisma,
    secretCipher,
    appLogger,
    healthChecker,
    dispose: async () => {
      await appLogger.shutdown();
      await Promise.all([prisma.$disconnect(), logsPrisma.$disconnect()]);
    },
  };
}
