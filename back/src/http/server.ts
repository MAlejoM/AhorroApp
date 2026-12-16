import { createContainer } from '@ahorroapp/core';
import { loadEnv } from '../config/env';
import { createApp } from './app';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const container = createContainer({
    databaseUrl: env.DATABASE_URL,
    logsDatabaseUrl: env.LOGS_DATABASE_URL,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    masterEncryptionKey: env.MASTER_ENCRYPTION_KEY,
    resendApiKey: env.RESEND_API_KEY,
    emailFrom: env.EMAIL_FROM,
    logLevel: env.LOG_LEVEL,
    logConsole: env.LOG_CONSOLE,
    logToDb: env.LOG_TO_DB,
    logsFlushIntervalMs: env.LOGS_FLUSH_INTERVAL_MS,
    logsBatchSize: env.LOGS_BATCH_SIZE,
    version: '0.1.0',
  });

  const corsOrigins = env.CORS_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const skipLogPaths = env.LOG_REQUESTS_SKIP_PATHS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const app = createApp({
    healthChecker: container.healthChecker,
    logger: container.appLogger.logger,
    cronSecret: env.CRON_SECRET,
    cookieSecret: env.COOKIE_SECRET.trim() || env.JWT_SECRET,
    refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    corsOrigins,
    isProduction: env.NODE_ENV === 'production',
    trustProxy: env.RATE_LIMIT_TRUST_PROXY,
    globalRateLimitMax: env.RATE_LIMIT_GLOBAL_MAX,
    loginRateLimitMax: env.RATE_LIMIT_LOGIN_MAX,
    skipLogPaths,
    jwtProvider: container.jwtProvider,
    authService: container.authService,
    workspaceService: container.workspaceService,
    incomeAllocationService: container.incomeAllocationService,
    portfolioFxService: container.portfolioFxService,
  });

  const server = app.listen(env.PORT, () => {
    container.appLogger.logger.info('server_started', {
      context: 'bootstrap',
      port: env.PORT,
      env: env.NODE_ENV,
    });
  });
  server.requestTimeout = 30_000;

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    container.appLogger.logger.info('server_shutting_down', { context: 'bootstrap', signal });
    const forceTimer = setTimeout(() => {
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(async () => {
      await container.dispose();
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    container.appLogger.logger.error('unhandled_rejection', {
      context: 'bootstrap',
      reason: reason instanceof Error ? reason.message : String(reason),
    });
  });
}

void bootstrap().catch((err) => {
  process.stderr.write(`Fatal bootstrap error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
