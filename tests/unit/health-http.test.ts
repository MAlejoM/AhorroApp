import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAppLogger, type IHealthChecker } from '@ahorroapp/core';
import { createApp } from '@ahorroapp/back/src/http/app';
import { computeCronSignature } from '@ahorroapp/back/src/middlewares/cronGuard';

const CRON_SECRET = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

function buildTestApp(healthChecker: IHealthChecker, nowSeconds = 1_700_000_000) {
  const appLogger = createAppLogger({
    level: 'error',
    console: false,
    logToDb: false,
  });

  return createApp({
    healthChecker,
    logger: appLogger.logger,
    cronSecret: CRON_SECRET,
    corsOrigins: ['http://localhost:8081'],
    isProduction: false,
    trustProxy: false,
    globalRateLimitMax: 100,
    skipLogPaths: ['/api/health'],
    nowSecondsFn: () => nowSeconds,
  });
}

describe('HTTP App & Health Endpoints', () => {
  it('returns 200 OK when both databases are up', async () => {
    const app = buildTestApp({
      check: async () => ({
        status: 'ok',
        db: 'up',
        logsDb: 'up',
        timestamp: '2026-12-03T16:00:00.000Z',
        version: '0.1.0',
      }),
    });

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns 503 when any database is down', async () => {
    const app = buildTestApp({
      check: async () => ({
        status: 'degraded',
        db: 'up',
        logsDb: 'down',
        timestamp: '2026-12-03T16:00:00.000Z',
        version: '0.1.0',
      }),
    });

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('degraded');
    expect(res.body.logsDb).toBe('down');
  });

  it('validates HMAC signature with raw JSON body on cron ping endpoint', async () => {
    const now = 1_700_000_000;
    const app = buildTestApp(
      {
        check: async () => ({
          status: 'ok',
          db: 'up',
          logsDb: 'up',
          timestamp: '2026-12-03T16:00:00.000Z',
          version: '0.1.0',
        }),
      },
      now,
    );

    const body = JSON.stringify({ trigger: 'manual' });
    const ts = String(now);
    const sig = computeCronSignature(CRON_SECRET, ts, 'POST', '/api/internal/cron/ping', body);

    const okRes = await request(app)
      .post('/api/internal/cron/ping')
      .set('Content-Type', 'application/json')
      .set('x-cron-timestamp', ts)
      .set('x-cron-signature', sig)
      .send(body);

    expect(okRes.status).toBe(200);
    expect(okRes.body.status).toBe('ok');

    const badRes = await request(app)
      .post('/api/internal/cron/ping')
      .set('Content-Type', 'application/json')
      .set('x-cron-timestamp', ts)
      .set('x-cron-signature', 'bad-sig')
      .send(body);

    expect(badRes.status).toBe(401);
  });
});
