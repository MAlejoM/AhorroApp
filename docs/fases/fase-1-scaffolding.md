# Fase 1 — Especificación Técnica de Scaffolding e Infraestructura Base

> Documento técnico detallado para estudiar, validar y copiar en **Notion** antes de iniciar la escritura de código de la **Fase 1**. Define la arquitectura exacta del monorepo `pnpm`, la compatibilidad con Expo/Metro, el `shared-kernel` financiero, las 2 bases de datos (operacional + logs optimizada para Neon Free Tier), las primitivas criptográficas y el flujo CI.

---

## 1. Resumen y Alcance de la Fase 1

### Objetivo
Construir un **Walking Skeleton** (esqueleto funcional de punta a punta) que compile, pase tests unitarios y de integración en Docker/CI, y conecte la app **Expo (iOS, Android y Web)** contra el backend **Express + Prisma** leyendo PostgreSQL real.

### Qué ENTRA en Fase 1
- Monorepo `pnpm` (`shared/`, `core/`, `back/`, `mobile/`, `tests/`) con TypeScript estricto y Husky.
- Paquete `@ahorroapp/shared` (DTOs, esquemas Valibot compartidos y utilidades puras multiplataforma).
- `shared-kernel` en `@ahorroapp/core`: `Entity`, `ValueObject`, `Money` (`decimal.js`), `Dates` (`America/Argentina/Buenos_Aires`), `DomainError`, `ApiError`.
- Esquemas Prisma 5 duales (`schema.prisma` operacional + `logs/schema.prisma`) y `AsyncBatchTransport` *event-driven*.
- Docker Compose local (PostgreSQL 16 desarrollo `:5436` + PostgreSQL test `tmpfs` `:5437`).
- Primitivas de seguridad en `back/` e infraestructura: `GET /api/health`, `AesGcmSecretCipher`, `CronHttpGuard` (HMAC-SHA256), redacción de secretos en logs y rate limiting base.
- App `mobile/` con Expo Router + NativeWind v4 + React Native Web + `apiClient` + hooks propios livianos (`useApi`) + pantalla inicial de diagnóstico conectada a `/api/health`.
- Workflow CI en GitHub Actions (`typecheck`, `test:unit`, `test:integration`, `expo export --platform web`).

### Qué queda FUERA (Fase 2+)
- Registro/Login completo de usuarios y biometría (solo se dejan las tablas base en Prisma y el esqueleto de auth).
- Motor de ingresos, reglas de asignación, FCI TNA, Presupuesto Libre y simulador (Fase 2).
- Conectores Binance/PPI y Smart Import (Fase 3).

---

## 2. Arquitectura del Monorepo y Compatibilidad `pnpm` + Expo Metro

### 2.1. Por qué un paquete `@ahorroapp/shared` separado de `@ahorroapp/core`
En Expo (React Native / iOS / Android), el bundler **Metro** no puede importar módulos que dependan de Node.js (`crypto`, `fs`, `winston`) o de `@prisma/client`. Por eso se mantiene la separación limpia de paquetes estilo Geiko más un paquete liviano `shared/`:

| Paquete | Nombre NPM | Puede correr en Browser/Mobile | Responsabilidad |
|---|---|---|---|
| `shared/` | `@ahorroapp/shared` | **Sí** (TS puro + Valibot + `decimal.js`) | DTOs de request/response, esquemas Valibot compartidos, constantes de moneda y helpers puros de preview |
| `core/` | `@ahorroapp/core` | No (Node.js) | Dominio DDD (`Entity`, `Money`, Agregados), `AppServices`, `Container` DI, Prisma (2 clientes), `AsyncBatchTransport` |
| `back/` | `@ahorroapp/back` | No (Node.js) | Express 4, controllers HTTP, middlewares (`auth`, `rateLimiter`, `requestLogger`, `cronGuard`), `Dockerfile` |
| `mobile/` | `@ahorroapp/mobile` | **Sí** (iOS / Android / Web) | Expo Router, NativeWind v4, `apiClient`, `tokenStore` (`SecureStore` / Web), hooks propios y UI |
| `tests/` | `@ahorroapp/tests` | No (Vitest) | Tests unitarios (`core/`), integración (`back/` + Postgres `:5437`) y contractuales (fixtures) |

### 2.2. Árbol Completo de Archivos a Crear en Fase 1

```text
AhorroApp/
├── .npmrc                               # node-linker=hoisted (clave para Metro + pnpm)
├── .env.example
├── package.json                         # Scripts globales + Husky
├── pnpm-workspace.yaml                  # packages: shared, core, back, mobile, tests
├── tsconfig.base.json                   # Strict TS compartido
├── docker-compose.yml                   # Postgres dev (:5436)
├── docker-compose.test.yml              # Postgres test tmpfs (:5437)
├── .github/workflows/ci.yml
├── .husky/{pre-commit, pre-push}
├── shared/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts
│       ├── contracts/health.ts          # HealthResponseDTO + Valibot schemas compartidos
│       └── constants/currencies.ts      # ARS, USD, USDT, etc.
├── core/
│   ├── package.json
│   ├── tsconfig.json
│   ├── prisma/
│   │   ├── schema.prisma                # BD operacional (User, Workspace, Membership, RefreshToken)
│   │   └── logs/schema.prisma           # BD de logs (AppLog, HttpRequestLog)
│   └── src/
│       ├── shared-kernel/{Entity.ts, ValueObject.ts, Money.ts, Dates.ts, Errors.ts}
│       ├── infrastructure/
│       │   ├── prisma/{client.ts, logs-client.ts}
│       │   ├── logger/{logger.ts, AsyncBatchTransport.ts}
│       │   ├── security/AesGcmSecretCipher.ts
│       │   └── di/container.ts
│       └── index.ts
├── back/
│   ├── package.json
│   ├── tsconfig.json
│   ├── Dockerfile
│   └── src/
│       ├── config/env.ts                # Validación Valibot de env vars sin fallbacks inseguros
│       ├── controllers/HealthController.ts
│       ├── middlewares/{errorHandler.ts, requestLogger.ts, rateLimiter.ts, cronGuard.ts}
│       └── http/{app.ts, routes.ts, server.ts}
├── mobile/
│   ├── package.json
│   ├── tsconfig.json
│   ├── app.config.ts                    # Config dinámica dev/tst/prd
│   ├── eas.json                         # Perfiles EAS Build & Submit
│   ├── metro.config.js                  # Soporte monorepo + NativeWind
│   ├── tailwind.config.js
│   ├── global.css
│   └── src/
│       ├── app/{_layout.tsx, index.tsx}
│       ├── lib/{apiClient.ts, useApi.ts}
│       └── storage/tokenStore.ts        # SecureStore (nativo) + fallback Web
└── tests/
    ├── package.json
    ├── vitest.config.ts                 # Unit
    ├── vitest.integration.config.ts     # Integration (:5437)
    ├── helpers/test-db.ts
    ├── unit/{money.test.ts, dates.test.ts, aes-gcm.test.ts, cron-guard.test.ts}
    └── integration/health.test.ts
```

### 2.3. Configuración Crítica para `pnpm 12` + Metro (`nodeLinker: hoisted`)
`pnpm` por defecto usa symlinks estrictos en `.pnpm/` que históricamente rompen la resolución de módulos de **Metro Bundler** en React Native / Expo. En `pnpm 12`, estas directivas se declaran directamente en `pnpm-workspace.yaml` (y opcionalmente en `.npmrc` para compatibilidad con versiones anteriores):

1. Configurar en `pnpm-workspace.yaml`:
```yaml
nodeLinker: hoisted
shamefullyHoist: true
allowBuilds:
  '@prisma/client': true
  '@prisma/engines': true
  esbuild: true
  prisma: true
```
2. En `mobile/metro.config.js`, incluir la raíz del monorepo en `watchFolders` y resolver `node_modules` tanto de `mobile/` como de la raíz, envolviendo con `withNativeWind`:
```js
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '..');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

module.exports = withNativeWind(config, { input: './global.css' });
```

---

## 3. Identidad Multiplataforma y Entornos (`app.config.ts`)

Para poder instalar en el mismo teléfono la versión de desarrollo, la de QA en pareja (`tst`) y la versión final de tienda (`prd`) sin sobrescribirse entre sí:

| Entorno (`APP_ENV`) | Nombre Visible en Teléfono | iOS `bundleIdentifier` | Android `package` | Esquema Deep Link |
|---|---|---|---|---|
| `development` | `AhorroApp (Dev)` | `app.ahorro.mobile.dev` | `app.ahorro.mobile.dev` | `ahorroapp-dev://` |
| `preview` (`tst`) | `AhorroApp (QA)` | `app.ahorro.mobile.tst` | `app.ahorro.mobile.tst` | `ahorroapp-tst://` |
| `production` (`prd`) | `AhorroApp` | `app.ahorro.mobile` | `app.ahorro.mobile` | `ahorroapp://` |

### Perfiles `eas.json`
- **`development`**: `developmentClient: true`, `distribution: internal` (para probar módulos nativos reales en dispositivo).
- **`preview`**: genera `.apk` directo en Android (fácil de instalar por link para tu novia/testers sin Play Store) y build interno iOS Ad-Hoc / TestFlight.
- **`production`**: genera `.aab` (Android) e `.ipa` (iOS) listos para `eas submit`.

---

## 4. Diseño del `shared-kernel` en `@ahorroapp/core`

### 4.1. `Money.ts` (Basado en `decimal.js`)
- **Invariante:** nunca usar `number` de JavaScript en cálculos financieros.
- Constructor privado: `Money.fromDecimal(amount, currency)` y `Money.zero(currency)`.
- Escala por moneda:
  - Fiat (`ARS`, `USD`): `2` decimales para visualización/liquidación (`ROUND_HALF_UP`), manteniendo precisión intermedia de `6` decimales al multiplicar por tipos de cambio.
  - Crypto / Cuotapartes (`USDT`, `BTC`, `ETH`): hasta `8` decimales.
- Operaciones seguras: `add(other)`, `subtract(other)` (lanzan `DomainError` si `currency !== other.currency`), `multiply(factor)`, `percentage(pct)`, `convertWith(rate: ExchangeRate)`.

### 4.2. `Dates.ts` (`America/Argentina/Buenos_Aires`)
- Zona canónica constante: `BUSINESS_TZ = 'America/Argentina/Buenos_Aires'` (UTC-3 fijo, sin horario de verano).
- Helpers puros (usando `Intl.DateTimeFormat` o `luxon`/`date-fns-tz` sin depender de la zona del SO del servidor):
  - `nowUtc(): Date`
  - `toArgentinaDateKey(date: Date): string` (`YYYY-MM-DD`)
  - `startOfArgentinaMonthUtc(year, month): Date`
  - `daysBetweenArgentinaDates(from: Date, to: Date): number` (crítico para el cálculo diario de `YieldProfile` FCI).

---

## 5. Persistencia Dual (Operacional + Logs) Optimizada para Neon

Se adopta el patrón estándar de Geiko de **2 bases de datos separadas** (`ahorroapp` + `ahorroapp_logs`) con 2 esquemas Prisma en `core/prisma/`:

### 5.1. Esquema Inicial de Fase 1
- **Operacional (`core/prisma/schema.prisma`):**
  - `User` (`id`, `email`, `passwordHash`, `displayName`, `status`, `biometricsEnabled`, `createdAt`, `updatedAt`)
  - `Workspace` (`id`, `name`, `type` [`PERSONAL` | `SHARED`], `baseCurrency`, `createdAt`)
  - `WorkspaceMembership` (`id`, `workspaceId`, `userId`, `role` [`OWNER` | `MEMBER`], `joinedAt`)
  - `RefreshToken` (`id`, `userId`, `tokenHash`, `deviceLabel`, `expiresAt`, `revokedAt`)
- **Logs (`core/prisma/logs/schema.prisma`):**
  - `AppLog` (`id`, `level`, `context`, `message`, `metaJson`, `createdAt`)
  - `HttpRequestLog` (`id`, `method`, `path`, `statusCode`, `durationMs`, `userId`, `ipHash`, `createdAt`)

### 5.2. Configuración Neon: `DATABASE_URL` vs `DIRECT_URL`
Neon usa **PgBouncer** en su URL pooled (necesaria para Prisma en runtime), pero `prisma migrate` requiere conexión directa sin pooler:
```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

### 5.3. Salvaguarda `AsyncBatchTransport` para Neon Free Tier (100 CU-h / 0.5 GB)
Para replicar el logging asíncrono de Geiko **sin impedir que Neon duerma a los 5 minutos**:
1. **Flush estrictamente *event-driven*:** el timer de batch solo se arma cuando entra al menos 1 log al buffer (`if (!this.timer && this.buffer.length > 0)`), y se limpia inmediatamente tras hacer `createMany` en `ahorroapp_logs`. Si no hay tráfico HTTP, el transporte emite **0 queries** y Neon entra en `scale-to-zero`.
2. **Desactivar logs verbosos en producción free tier:** `LOG_PRISMA_QUERIES=false`, `LOG_REQUESTS_SKIP_PATHS=/api/health`.
3. **Política de retención 30 días:** dentro del mismo Cron HTTP periódico se ejecuta un `deleteMany` de registros en `ahorroapp_logs` con `createdAt < now - 30d` para mantener el storage muy por debajo del tope de 0.5 GB.

### 5.4. Puertos Docker Locales
- Desarrollo (`docker-compose.yml`): PostgreSQL 16 en puerto **`5436`** (con dos DBs creadas por init script: `ahorroapp_dev` y `ahorroapp_logs_dev`), evitando colisiones con proyectos de Geiko (`5434` en AMAP, `5435` en KinesioCenter).
- Integración (`docker-compose.test.yml`): PostgreSQL 16 en **`tmpfs`** en puerto **`5437`** para ejecutar la suite en segundos y descartar estado al terminar.

---

## 6. Backend Base (`back/`) y Primitivas de Seguridad

### 6.1. Endpoints de Fase 1
- `GET /api/health`: ejecuta `SELECT 1` sobre ambos clientes Prisma (operacional y logs), verifica configuración válida y responde `200 OK` con `{ status: "ok", db: "up", logsDb: "up", timestamp, version }`.

### 6.2. `AesGcmSecretCipher` (`ISecretCipher`)
- Algoritmo: `aes-256-gcm` de `node:crypto`.
- Clave maestra `MASTER_ENCRYPTION_KEY`: 32 bytes codificados en hex (64 chars) o base64, validada estrictamente al boot con Valibot (aborta al iniciar si falta o tiene longitud incorrecta).
- Cada cifrado genera un IV criptográfico aleatorio de **12 bytes** (`crypto.randomBytes(12)`) y guarda `{ keyVersion: 1, iv, authTag, ciphertext }`.

### 6.3. `CronHttpGuard` (Protección de Jobs sin Worker Permanente)
Todo endpoint `/api/internal/cron/*` exige:
1. Header `x-cron-timestamp` (epoch en segundos). Se rechaza con `401` si difiere más de **300 segundos** (5 min) respecto al reloj del servidor (anti-replay).
2. Header `x-cron-signature`: `HMAC-SHA256(CRON_SECRET, "${timestamp}.${method}.${path}.${rawBody}")`, comparado en tiempo constante con `crypto.timingSafeEqual`.

### 6.4. Variables de Entorno Obligatorias (`.env.example`)

```env
# Runtime
NODE_ENV=development
PORT=3001
TZ=America/Argentina/Buenos_Aires

# PostgreSQL (Operacional + Logs)
DATABASE_URL=postgresql://ahorro:ahorro@localhost:5436/ahorroapp_dev
DIRECT_URL=postgresql://ahorro:ahorro@localhost:5436/ahorroapp_dev
LOGS_DATABASE_URL=postgresql://ahorro:ahorro@localhost:5436/ahorroapp_logs_dev
LOGS_DIRECT_URL=postgresql://ahorro:ahorro@localhost:5436/ahorroapp_logs_dev

# Seguridad (sin fallbacks en produccion)
JWT_SECRET=replace_with_openssl_rand_hex_64
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_TTL_DAYS=30
MASTER_ENCRYPTION_KEY=replace_with_openssl_rand_hex_32
CRON_SECRET=replace_with_openssl_rand_hex_32

# Logging
LOG_CONSOLE=true
LOG_LEVEL=info
LOG_TO_DB=true
LOGS_FLUSH_INTERVAL_MS=5000
LOGS_BATCH_SIZE=50

# CORS & Rate Limit
CORS_ORIGINS=http://localhost:8081,http://localhost:19006
RATE_LIMIT_GLOBAL_MAX=200
RATE_LIMIT_LOGIN_MAX=5

# Mobile (Expo public env)
EXPO_PUBLIC_API_URL=http://localhost:3001
EXPO_PUBLIC_APP_ENV=development
```

---

## 7. Frontend Multiplataforma (`mobile/`) con Hooks Propios

Siguiendo la preferencia de minimizar dependencias externas (estilo `services/` + `useCrud` de Geiko):

1. **`src/storage/tokenStore.ts`**:
   - En iOS / Android (`Platform.OS !== 'web'`): usa `expo-secure-store` (`setItemAsync`, `getItemAsync`, `deleteItemAsync`).
   - En Web: almacenamiento en memoria para el `accessToken` + estrategia controlada para sesión web.
2. **`src/lib/apiClient.ts`**:
   - Wrapper tipado sobre `fetch` con base URL desde `EXPO_PUBLIC_API_URL`, timeout configurable (`AbortController`), inyección automática de `Authorization: Bearer <token>`, parseo uniforme de `ApiError` y cola de refresh automático para peticiones `401` (que se completará en Fase 2).
3. **`src/lib/useApi.ts`**:
   - Hook propio liviano (`{ data, loading, error, refetch }`) con soporte para `RefreshControl` (pull-to-refresh nativo en iOS/Android) y cancelación segura al desmontar el componente.
4. **Estilos (`NativeWind v4`)**:
   - Configurado con `tailwind.config.js` y `global.css` para compartir clases utilitarias entre iOS, Android y Web.

---

## 8. CI/CD en GitHub Actions y Calidad (`Husky`)

### Workflow `.github/workflows/ci.yml`
Disparado en `push` y `pull_request` hacia `dev`, `tst` y `prd`:
1. `pnpm install --frozen-lockfile`
2. `pnpm prisma:generate`
3. `pnpm typecheck` (chequea `shared`, `core`, `back`, `mobile`, `tests`)
4. `pnpm test:unit` (Vitest puro sobre `Money`, `Dates`, `AesGcmSecretCipher`, `CronHttpGuard`)
5. `pnpm test:integration` (levanta servicio `postgres:16-alpine`, corre `prisma migrate deploy` en ambas BDs y prueba `GET /api/health`)
6. `pnpm --filter @ahorroapp/mobile export:web` (verifica que el export estático para Cloudflare Pages compile sin errores)

### Hooks Husky
- **`pre-commit`**: ejecuta `pnpm typecheck` (o `lint-staged`) para no subir código roto.
- **`pre-push`**: bloquea pushes directos a `prd` / `main` (todo entra vía PR desde `tst`).

---

## 9. Checklist Secuencial de Implementación y Definition of Done (Fase 1)

- [ ] **Paso 1:** Crear `.npmrc`, `pnpm-workspace.yaml`, `package.json` raíz, `tsconfig.base.json` y Husky hooks.
- [ ] **Paso 2:** Crear `@ahorroapp/shared` (`HealthResponseDTO`, `CurrencyCode`, esquemas Valibot base).
- [ ] **Paso 3:** Crear `@ahorroapp/core` con `shared-kernel` (`Entity`, `ValueObject`, `Money`, `Dates`, `Errors`), `AesGcmSecretCipher`, `AsyncBatchTransport` event-driven y los 2 esquemas Prisma.
- [ ] **Paso 4:** Crear `docker-compose.yml` (`:5436`) y `docker-compose.test.yml` (`:5437`), correr primeras migraciones y verificar ambos clientes Prisma.
- [ ] **Paso 5:** Crear `@ahorroapp/back` con `env.ts` (Valibot), middlewares de seguridad, `CronHttpGuard` y `GET /api/health`.
- [ ] **Paso 6:** Crear `@ahorroapp/mobile` con Expo Router + NativeWind v4 + `metro.config.js` + `apiClient` + `useApi` + pantalla de estado conectada a `/api/health`.
- [ ] **Paso 7:** Crear suite `@ahorroapp/tests` (unit + integration) y workflow `.github/workflows/ci.yml`.
- [ ] **Paso 8:** Validar en Neon Free Tier (2 bases creadas) y confirmar que `npx expo export --platform web` genera `dist/` limpio.

### Criterios de Cierre (Definition of Done)
1. `pnpm typecheck` pasa con **0 errores** en los 5 paquetes.
2. `pnpm test` ejecuta y pasa 100% de tests unitarios e integración contra Postgres real en Docker (`:5437`).
3. `mobile/` abre sin warnings bloqueantes en **Web** y en **iOS/Android** (Expo Go o simulador) mostrando `status: "ok"` desde `back/`.
4. El workflow `ci.yml` corre en verde en GitHub Actions sobre el repo privado `MAlejoM/AhorroApp`.
