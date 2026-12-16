import { createPrismaClient } from '../prisma/client';
import { createLogsPrismaClient } from '../prisma/logs-client';
import { PrismaAllocationRepository } from '../repositories/PrismaAllocationRepository';
import { PrismaIdentityRepository } from '../repositories/PrismaIdentityRepository';
import { PrismaPortfolioRepository } from '../repositories/PrismaPortfolioRepository';
import { AesGcmSecretCipher } from '../security/AesGcmSecretCipher';
import type { ISecretCipher } from '../security/ISecretCipher';
import type { IPasswordHasher } from '../security/IPasswordHasher';
import { ScryptPasswordHasher } from '../security/ScryptPasswordHasher';
import type { IJwtProvider } from '../security/IJwtProvider';
import { JwtHs512Provider, parseExpiresInSeconds } from '../security/JwtHs512Provider';
import type { IEmailSender } from '../email/IEmailSender';
import { NoopEmailSender } from '../email/NoopEmailSender';
import { ResendEmailSender } from '../email/ResendEmailSender';
import { createAppLogger, type AppLogger } from '../logger/logger';
import { PrismaHealthChecker, type IHealthChecker } from '../health/HealthChecker';
import type { IFxRateProvider } from '../fx/IFxRateProvider';
import { DolarApiProvider } from '../fx/DolarApiProvider';
import { CoinGeckoCryptoPriceProvider } from '../fx/CoinGeckoCryptoPriceProvider';
import type { ICryptoPriceProvider } from '../../modules/portfolio/domain/ICryptoPriceProvider';
import { AuthAppService } from '../../modules/identity/application/AuthAppService';
import { WorkspaceAppService } from '../../modules/identity/application/WorkspaceAppService';
import { IncomeAllocationAppService } from '../../modules/allocation/application/IncomeAllocationAppService';
import { PortfolioFxAppService } from '../../modules/portfolio/application/PortfolioFxAppService';

export interface ContainerConfig {
  databaseUrl: string;
  logsDatabaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn?: string;
  refreshTokenTtlDays?: number;
  masterEncryptionKey: string;
  resendApiKey?: string;
  emailFrom?: string;
  logLevel: string;
  logConsole: boolean;
  logToDb: boolean;
  logsFlushIntervalMs: number;
  logsBatchSize: number;
  version?: string;
}

export interface CoreContainer {
  secretCipher: ISecretCipher;
  passwordHasher: IPasswordHasher;
  jwtProvider: IJwtProvider;
  emailSender: IEmailSender;
  fxProvider: IFxRateProvider;
  cryptoPriceProvider: ICryptoPriceProvider;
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
  const jwtProvider = new JwtHs512Provider(
    config.jwtSecret,
    parseExpiresInSeconds(config.jwtExpiresIn ?? '15m'),
  );
  const emailSender: IEmailSender =
    config.resendApiKey && config.resendApiKey.trim().length > 0
      ? new ResendEmailSender(
          config.resendApiKey.trim(),
          config.emailFrom ?? 'AhorroApp <no-reply@ahorroapp.local>',
        )
      : new NoopEmailSender();

  const fxProvider = new DolarApiProvider(prisma);
  const cryptoPriceProvider = new CoinGeckoCryptoPriceProvider();
  const appLogger = createAppLogger({
    level: config.logLevel,
    console: config.logConsole,
    logToDb: config.logToDb,
    logsPrisma,
    flushIntervalMs: config.logsFlushIntervalMs,
    batchSize: config.logsBatchSize,
  });
  const healthChecker = new PrismaHealthChecker(
    prisma,
    logsPrisma,
    config.version ?? '0.1.0',
    config.logToDb,
  );

  const identityRepo = new PrismaIdentityRepository(prisma);
  const allocationRepo = new PrismaAllocationRepository(prisma);
  const portfolioRepo = new PrismaPortfolioRepository(prisma);

  const authService = new AuthAppService(
    identityRepo,
    passwordHasher,
    jwtProvider,
    emailSender,
    config.refreshTokenTtlDays ?? 30,
  );
  const workspaceService = new WorkspaceAppService(identityRepo, emailSender);
  const incomeAllocationService = new IncomeAllocationAppService(allocationRepo, fxProvider);
  const portfolioFxService = new PortfolioFxAppService(portfolioRepo, fxProvider, cryptoPriceProvider);

  return {
    secretCipher,
    passwordHasher,
    jwtProvider,
    emailSender,
    fxProvider,
    cryptoPriceProvider,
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
