import * as v from 'valibot';

const BooleanFlagSchema = v.pipe(
  v.optional(v.string(), 'false'),
  v.transform((val) => val.toLowerCase() === 'true'),
);

const PositiveIntSchema = (fallback: string) =>
  v.pipe(
    v.optional(v.string(), fallback),
    v.transform((val) => Number.parseInt(val, 10)),
    v.number(),
    v.integer(),
    v.minValue(1),
  );

const TrustProxySchema = v.pipe(
  v.optional(v.string(), 'false'),
  v.transform((val) => {
    const normalized = val.trim().toLowerCase();
    if (normalized === '' || normalized === 'false') return 0;
    if (normalized === 'true') return 1;
    if (/^\d+$/.test(normalized)) return Number.parseInt(normalized, 10);
    return Number.NaN;
  }),
  v.number('RATE_LIMIT_TRUST_PROXY debe ser booleano o entero entre 0 y 10'),
  v.integer('RATE_LIMIT_TRUST_PROXY debe ser entero entre 0 y 10'),
  v.minValue(0, 'RATE_LIMIT_TRUST_PROXY debe ser >= 0'),
  v.maxValue(10, 'RATE_LIMIT_TRUST_PROXY debe ser <= 10'),
);

function isValidMasterEncryptionKey(rawKey: string): boolean {
  const trimmed = rawKey.trim();
  const isHex = /^[0-9a-fA-F]{64}$/.test(trimmed);
  const keyBuffer = isHex ? Buffer.from(trimmed, 'hex') : Buffer.from(trimmed, 'base64');
  return keyBuffer.length === 32;
}

function hasDatabaseTls(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.includes('sslmode=require') || lower.includes('sslmode=verify-full') || lower.includes('ssl=true');
}

const DEFAULT_DEV_CORS = 'http://localhost:8081,http://localhost:19006';

const BaseEnvSchema = v.object({
  NODE_ENV: v.optional(v.picklist(['development', 'test', 'production']), 'development'),
  PORT: PositiveIntSchema('3001'),
  TZ: v.optional(v.string(), 'America/Argentina/Buenos_Aires'),

  DATABASE_URL: v.pipe(v.string(), v.minLength(10, 'DATABASE_URL es obligatoria')),
  DIRECT_URL: v.optional(v.string()),
  LOGS_DATABASE_URL: v.pipe(v.string(), v.minLength(10, 'LOGS_DATABASE_URL es obligatoria')),
  LOGS_DIRECT_URL: v.optional(v.string()),

  JWT_SECRET: v.pipe(v.string(), v.minLength(32, 'JWT_SECRET debe tener al menos 32 caracteres')),
  JWT_EXPIRES_IN: v.optional(v.string(), '15m'),
  REFRESH_TOKEN_TTL_DAYS: PositiveIntSchema('30'),
  COOKIE_SECRET: v.optional(v.string(), ''),
  RESEND_API_KEY: v.optional(v.string(), ''),
  EMAIL_FROM: v.optional(v.string(), 'AhorroApp <no-reply@ahorroapp.local>'),
  MASTER_ENCRYPTION_KEY: v.pipe(
    v.string(),
    v.check(
      isValidMasterEncryptionKey,
      'MASTER_ENCRYPTION_KEY debe decodificar exactamente a 32 bytes (64 hex chars o base64 equivalente)',
    ),
  ),
  CRON_SECRET: v.pipe(v.string(), v.minLength(32, 'CRON_SECRET debe tener al menos 32 caracteres')),

  LOG_CONSOLE: BooleanFlagSchema,
  LOG_LEVEL: v.optional(v.picklist(['error', 'warn', 'info', 'debug']), 'info'),
  LOG_TO_DB: BooleanFlagSchema,
  LOG_REQUESTS_SKIP_PATHS: v.optional(v.string(), '/api/health,/api/health/live'),
  LOGS_FLUSH_INTERVAL_MS: PositiveIntSchema('5000'),
  LOGS_BATCH_SIZE: PositiveIntSchema('50'),

  CORS_ORIGINS: v.optional(v.string(), DEFAULT_DEV_CORS),
  RATE_LIMIT_TRUST_PROXY: TrustProxySchema,
  RATE_LIMIT_GLOBAL_MAX: PositiveIntSchema('200'),
  RATE_LIMIT_LOGIN_MAX: PositiveIntSchema('5'),
});

const EnvSchema = v.pipe(
  BaseEnvSchema,
  v.check(
    (env) => env.JWT_SECRET.trim() !== env.MASTER_ENCRYPTION_KEY.trim(),
    'JWT_SECRET debe ser distinto de MASTER_ENCRYPTION_KEY',
  ),
  v.check(
    (env) => env.NODE_ENV !== 'production' || env.JWT_SECRET.length >= 64,
    'En produccion JWT_SECRET debe tener al menos 64 caracteres para HS512',
  ),
  v.check(
    (env) =>
      env.NODE_ENV !== 'production' ||
      (env.COOKIE_SECRET.trim().length >= 32 && env.COOKIE_SECRET.trim() !== env.JWT_SECRET.trim()),
    'En produccion COOKIE_SECRET debe tener al menos 32 caracteres y ser distinto de JWT_SECRET',
  ),
  v.check(
    (env) =>
      env.NODE_ENV !== 'production' ||
      (!env.CORS_ORIGINS.toLowerCase().includes('localhost') &&
        !env.CORS_ORIGINS.includes('127.0.0.1') &&
        env.CORS_ORIGINS.trim().length > 0),
    'En produccion CORS_ORIGINS debe configurarse explicitamente sin localhost',
  ),
  v.check(
    (env) =>
      env.NODE_ENV !== 'production' ||
      (hasDatabaseTls(env.DATABASE_URL) && hasDatabaseTls(env.LOGS_DATABASE_URL)),
    'En produccion DATABASE_URL y LOGS_DATABASE_URL deben exigir TLS (sslmode=require)',
  ),
);

export type AppEnv = v.InferOutput<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = v.safeParse(EnvSchema, source);
  if (!result.success) {
    const details = result.issues
      .map((issue) => `${issue.path?.map((p) => p.key).join('.') ?? 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuracion de entorno invalida: ${details}`);
  }
  return result.output;
}
