import { describe, expect, it } from 'vitest';
import { loadEnv } from '@ahorroapp/back/src/config/env';

const VALID_BASE_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  PORT: '3001',
  DATABASE_URL: 'postgresql://ahorro:ahorro@localhost:5437/ahorroapp_test',
  LOGS_DATABASE_URL: 'postgresql://ahorro:ahorro@localhost:5437/ahorroapp_logs_test',
  JWT_SECRET: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
  MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  CRON_SECRET: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
};

describe('loadEnv validation', () => {
  it('loads valid environment configuration', () => {
    const env = loadEnv(VALID_BASE_ENV);
    expect(env.PORT).toBe(3001);
    expect(env.NODE_ENV).toBe('test');
    expect(env.RATE_LIMIT_TRUST_PROXY).toBe(0);
  });

  it('rejects MASTER_ENCRYPTION_KEY that does not decode to 32 bytes', () => {
    expect(() =>
      loadEnv({
        ...VALID_BASE_ENV,
        MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef', // 16 bytes
      }),
    ).toThrowError(/MASTER_ENCRYPTION_KEY/);
  });

  it('rejects JWT_SECRET identical to MASTER_ENCRYPTION_KEY', () => {
    expect(() =>
      loadEnv({
        ...VALID_BASE_ENV,
        JWT_SECRET: VALID_BASE_ENV.MASTER_ENCRYPTION_KEY,
      }),
    ).toThrowError(/JWT_SECRET/);
  });

  it('parses numeric hops for RATE_LIMIT_TRUST_PROXY', () => {
    const env = loadEnv({ ...VALID_BASE_ENV, RATE_LIMIT_TRUST_PROXY: '2' });
    expect(env.RATE_LIMIT_TRUST_PROXY).toBe(2);

    const envTrue = loadEnv({ ...VALID_BASE_ENV, RATE_LIMIT_TRUST_PROXY: 'true' });
    expect(envTrue.RATE_LIMIT_TRUST_PROXY).toBe(1);
  });

  it('enforces strict production rules for CORS, TLS, and JWT_SECRET length', () => {
    expect(() =>
      loadEnv({
        ...VALID_BASE_ENV,
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://u:p@ep.neon.tech/db?sslmode=require',
        LOGS_DATABASE_URL: 'postgresql://u:p@ep.neon.tech/logs?sslmode=require',
      }),
    ).toThrowError(/CORS_ORIGINS/);

    expect(() =>
      loadEnv({
        ...VALID_BASE_ENV,
        NODE_ENV: 'production',
        CORS_ORIGINS: 'https://app.ahorro.com',
      }),
    ).toThrowError(/TLS/);

    const prod = loadEnv({
      ...VALID_BASE_ENV,
      NODE_ENV: 'production',
      COOKIE_SECRET: 'c1d2e3f4a5b60718293a4b5c6d7e8f90c1d2e3f4a5b60718293a4b5c6d7e8f90',
      CORS_ORIGINS: 'https://app.ahorro.com',
      DATABASE_URL: 'postgresql://u:p@ep.neon.tech/db?sslmode=require',
      LOGS_DATABASE_URL: 'postgresql://u:p@ep.neon.tech/logs?sslmode=require',
    });
    expect(prod.NODE_ENV).toBe('production');
  });
});
