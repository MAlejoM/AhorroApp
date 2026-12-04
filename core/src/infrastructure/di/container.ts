import { createPrismaClient, type AppPrismaClient } from '../prisma/client';
import { createLogsPrismaClient, type LogsPrismaClient } from '../prisma/logs-client';
import { AesGcmSecretCipher } from '../security/AesGcmSecretCipher';
import type { ISecretCipher } from '../security/ISecretCipher';
import type { IPasswordHasher } from '../security/IPasswordHasher';
import { ScryptPasswordHasher } from '../security/ScryptPasswordHasher';
import type { IJwtProvider } from '../security/IJwtProvider';
import { JwtHs512Provider } from '../security/JwtHs512Provider';
import { createAppLogger, type AppLogger } from '../logger/logger';
import { PrismaHealthChecker, type IHealthChecker } from '../health/HealthChecker';
import type { IFxRateProvider } from '../fx/IFxRateProvider';
import { DolarApiProvider } from '../fx/DolarApiProvider';
import { AuthAppService } from '../../modules/identity/application/AuthAppService';
import { WorkspaceAppService } from '../../modules/identity/application/WorkspaceAppService';
import { IncomeAllocationAppService } from '../../modules/allocation/application/IncomeAllocationAppService';
import { PortfolioFxAppService } from '../../modules/portfolio/application/PortfolioFxAppService';

export interface ContainerConfig {
  databaseUrl: string;
  logsDatabaseUrl: string;
  jwtSecret: string;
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
  passwordHasher: IPasswordHasher;
  jwtProvider: IJwtProvider;
  fxProvider: IFxRateProvider;
  appLogger: AppLogger;
  healthChecker: IHealthChecker;
  authService: AuthAppService;
  workspaceService: WorkspaceAppService;
  incomeAllocationService: IncomeAllocationAppService;
  portfolioFxService: PortfolioFxAppService;
  dispose: () => Promise<void>;
}

export function createContainer(config: ContainerConfig): CoreContainer {
  const prisma = createPrismaClient(config.databaseUrl);
  const logsPrisma = createLogsPrismaClient(config.logsDatabaseUrl);
  const secretCipher = new AesGcmSecretCipher(config.masterEncryptionKey);
  const passwordHasher = new ScryptPasswordHasher();
  const jwtProvider = new JwtHs512Provider(config.jwtSecret);
  const fxProvider = new DolarApiProvider(prisma);
  const appLogger = createAppLogger({
    level: config.logLevel,
    console: config.logConsole,
    logToDb: config.logToDb,
    logsPrisma,
    flushIntervalMs: config.logsFlushIntervalMs,
    batchSize: config.logsBatchSize,
  });
  const healthChecker = new PrismaHealthChecker(prisma, logsPrisma, config.version ?? '0.1.0');

  const authService = new AuthAppService(prisma, passwordHasher, jwtProvider);
  const workspaceService = new WorkspaceAppService(prisma);
  const incomeAllocationService = new IncomeAllocationAppService(prisma, fxProvider);
  const portfolioFxService = new PortfolioFxAppService(prisma, fxProvider);

  return {
    prisma,
    logsPrisma,
    secretCipher,
    passwordHasher,
    jwtProvider,
    fxProvider,
    appLogger,
    healthChecker,
    authService,
    workspaceService,
    incomeAllocationService,
    portfolioFxService,
    dispose: async () => {
      await appLogger.shutdown();
      await Promise.all([prisma.$disconnect(), logsPrisma.$disconnect()]);
    },
  };
}
