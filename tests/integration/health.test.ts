import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createContainer } from '@ahorroapp/core';
import { createApp } from '@ahorroapp/back/src/http/app';
import { getTestDatabaseUrls } from '../helpers/test-db';

describe('Integration: Health against real PostgreSQL', () => {
  const { databaseUrl, logsDatabaseUrl } = getTestDatabaseUrls();

  const container = createContainer({
    databaseUrl,
    logsDatabaseUrl,
    jwtSecret: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    masterEncryptionKey: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    logLevel: 'info',
    logConsole: false,
    logToDb: true,
    logsFlushIntervalMs: 1000,
    logsBatchSize: 10,
    version: '0.1.0',
  });

  afterAll(async () => {
    await container.dispose();
  });

  it('connects to operational and logs databases and persists a log batch', async () => {
    const app = createApp({
      healthChecker: container.healthChecker,
      logger: container.appLogger.logger,
      cronSecret: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      corsOrigins: ['http://localhost:8081'],
      isProduction: false,
      trustProxy: false,
      globalRateLimitMax: 100,
      skipLogPaths: [],
    });

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('up');
    expect(res.body.logsDb).toBe('up');
  });
});
