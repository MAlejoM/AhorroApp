import { describe, expect, it } from 'vitest';
import { loadEnv } from '@ahorroapp/back/src/config/env';

const VALID_BASE_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  PORT: '3001',
  DATABASE_URL: 'postgresql://ahorro:ahorro@localhost:5437/ahorroapp_test',
  LOGS_DATABASE_URL: 'postgresql://ahorro:ahorro@localhost:5437/ahorroapp_logs_test',
  JWT_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  CRON_SECRET: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
};

describe('loadEnv validation', () => {
  it('loads valid environment configuration', () => {
    const env = loadEnv(VALID_BASE_ENV);
    expect(env.PORT).toBe(3001);
    expect(env.NODE_ENV).toBe('test');
  });

  it('rejects MASTER_ENCRYPTION_KEY that does not decode to 32 bytes', () => {
    expect(() =>
      loadEnv({
        ...VALID_BASE_ENV,
        MASTER_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef', // 16 bytes
      }),
    ).toThrowError(/MASTER_ENCRYPTION_KEY/);
  });
});
