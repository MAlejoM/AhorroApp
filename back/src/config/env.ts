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

function isValidMasterEncryptionKey(rawKey: string): boolean {
  const trimmed = rawKey.trim();
  const isHex = /^[0-9a-fA-F]{64}$/.test(trimmed);
  const keyBuffer = isHex ? Buffer.from(trimmed, 'hex') : Buffer.from(trimmed, 'base64');
  return keyBuffer.length === 32;
}

const EnvSchema = v.object({
  NODE_ENV: v.optional(v.picklist(['development', 'test', 'production']), 'development'),
  PORT: PositiveIntSchema('3001'),
  TZ: v.optional(v.string(), 'America/Argentina/Buenos_Aires'),

  DATABASE_URL: v.pipe(v.string(), v.minLength(10, 'DATABASE_URL es obligatoria')),
  LOGS_DATABASE_URL: v.pipe(v.string(), v.minLength(10, 'LOGS_DATABASE_URL es obligatoria')),

  JWT_SECRET: v.pipe(v.string(), v.minLength(32, 'JWT_SECRET debe tener al menos 32 caracteres')),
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
  LOG_REQUESTS_SKIP_PATHS: v.optional(v.string(), '/api/health'),
  LOGS_FLUSH_INTERVAL_MS: PositiveIntSchema('5000'),
  LOGS_BATCH_SIZE: PositiveIntSchema('50'),

  CORS_ORIGINS: v.optional(v.string(), 'http://localhost:8081,http://localhost:19006'),
  RATE_LIMIT_TRUST_PROXY: BooleanFlagSchema,
  RATE_LIMIT_GLOBAL_MAX: PositiveIntSchema('200'),
  RATE_LIMIT_LOGIN_MAX: PositiveIntSchema('5'),
});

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
