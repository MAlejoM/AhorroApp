# Fase 2.5 — Hardening de Seguridad, Refactor Hexagonal/DDD Estricto y Balance Real Editable

> **Estado:** En Planificación — Prioridad Inmediata (bloqueante previo a despliegue online y QA en pareja)
> **Origen:** Consolidación de la auditoría integral de código/seguridad/dominio (2026-12-16) + sesión de decisiones `/grill-me`.
> **Nota sobre Fase 3:** Los conectores externos (Binance, PPI, Smart Import/OCR) quedan **en pausa** hasta cerrar esta fase y relevar qué APIs reales se encuentran disponibles para integrar.

---

## 1. Propósito y Resumen de Decisiones (`/grill-me`)

Antes de desplegar AhorroApp para uso diario en pareja y antes de abrir integraciones externas en Fase 3, **Fase 2.5** resuelve todos los bloqueantes críticos de build/infraestructura, endurece autenticación/sesiones/autorización, completa la arquitectura **Hexagonal + DDD estricta**, corrige las inconsistencias financieras del balance real y des-hardcodea las pantallas Expo para poder gestionar un patrimonio real y editable sin fricción.

| # | Eje de Decisión | Decisión Cerrada |
|---|---|---|
| 1 | **Orden de ataque** | Ejecutar **Fase 2.5** completa antes del despliegue online costo \$0 (Prioridad 2). **Fase 3 queda en pausa** mientras el usuario investiga APIs disponibles. |
| 2 | **Email, Auth e Invitaciones** | Integrar **Resend Free Tier** (3.000 emails/mes) detrás de puerto `IEmailSender` (adaptador noop/consola en dev/test) para verificación de email al registrarse, "Olvidé mi contraseña", cambio de contraseña autenticado e invitaciones `SHARED` con tokens de 128 bits hasheados (SHA-256) + rate limit estricto. |
| 3 | **Sesión Web y Refresh Token** | Cookie `HttpOnly; Secure; SameSite` para el Refresh Token en Web (access token solo en memoria JS) + `expo-secure-store` en iOS/Android. Rotación atómica, familia de tokens, sin falsos positivos post-logout y protección CSRF. *Referencia de diseño:* revisar el patrón de refresh/cookies de **Kinesia Center** antes de implementar. |
| 4 | **Espacios `SHARED` y `deleteAccount`** | `SHARED` computa su `SavingsPlan` y `Copilot` **únicamente** con cuentas `WORKSPACE_SHARED` (nunca `PRIVATE_TO_OWNER`). `OWNER` y `MEMBER` operan el día a día, pero solo `OWNER` gestiona miembros/invitaciones y edita reglas estructurales del `SavingsPlan`. Al borrar cuenta: anonimizar `AccountDeletionRequest` y `GoalContribution` (`userId = null`) y transferir cuentas `WORKSPACE_SHARED` al miembro restante. |
| 5 | **Balance Real Editable sin fricción** | Priorizar cuentas reales 100% editables (CRUD completo, historial de ajustes/movimientos/transferencias generales) para visualizar y mantener el patrimonio real consolidado sin obligar a imputar cada comida/gasto ni dividir cuentas de cenas. Mantener diseño limpio para habilitar vinculación opcional a futuro si se comercializa. |
| 6 | **Valuación FX, Cripto y Alertas** | **FX canónico configurable por Workspace** (default `MEP` para patrimonio/colchón; `CRYPTO` para `USDT`; `OFICIAL` u override manual al liquidar ingresos USD `HOURLY_POOL`). Habilitar TNA (`YieldProfile`) en `USDT`, agregar precio USD cacheado para `BTC`/`ETH` (`ICryptoPriceProvider`) y reparar las 3 `CoverageAlert` con variación real de 30 días desde `fx_rates`. |
| 7 | **Gasto Libre y Etapas del Plan** | `FreeSpendingBudget` se resetea a `0` cada mes (sin rollover; cuota diaria = restante / días restantes del mes en `America/Argentina/Buenos_Aires`). Transiciones de `SavingsPlanStage` sugeridas por alerta y confirmadas explícitamente por el usuario (`GET /copilot` 100% lectura pura; alerta automática si el colchón cae `< 80%`). |
| 8 | **Infraestructura y DB de Logs** | Mantener **dual Prisma** (`ahorroapp` + `ahorroapp_logs` restaurando `core/prisma/logs/schema.prisma` y corrigiendo `.gitignore` y `/api/health` para no despertar Neon cuando `LOG_TO_DB=false`) + **Neon Free Tier** + **Fly.io** (o VPS propio) + **Cloudflare Pages** (`app.tudominio` / `api.tudominio` si hay dominio propio). |
| 9 | **Refactor Hexagonal/DDD Estricto** | Crear interfaces de repositorio + adaptadores Prisma (`core/src/infrastructure/repositories/`), entidades `Entity<T>` y Value Objects (`Percentage`, `ExchangeRate`, `DateAR`, `EncryptedSecret`) para todos los agregados y ciclos de vida, mover puertos a `domain/`/`application/`, dejar de exportar `prisma`/`logsPrisma` en `core/src/index.ts`, y validar con Valibot tanto en controladores como en casos de uso. |

---

## 2. Tablero de Control por Subfases (Fase 2.5)

| Subfase | Alcance | Estado |
|---|---|---|
| **2.5.1 — Infraestructura, Prisma Dual, Neon & CI** | `2.5.1a` `.gitignore` + `logs/schema.prisma` + `schema.prisma` precisión/índices; `2.5.1b` `DolarApiProvider` caché/single-flight; `2.5.1c` `/health/live` + `/health/ready` + Neon scale-to-zero; `2.5.1d` `env.ts` + `Dockerfile` + `docker-compose.yml` + CI; `2.5.1e` install/generate/build/typecheck/unit tests | **Completada en código** *(pendiente correr `prisma migrate dev` con Docker encendido)* |
| **2.5.2 — Seguridad, Auth, Resend, Cookies Web & Cripto** | `2.5.2a` patrón `KinesioCenter` + Resend `IEmailSender` (verificación, reset, cambio clave, invitaciones 128-bit); `2.5.2b` cookie `HttpOnly` Web + rotación atómica refresh; `2.5.2c` `ForbiddenError` 403 + rate limits + RBAC `SHARED` + `deleteAccount` seguro; `2.5.2d` `AesGcm` AAD/keyVersion + `CronGuard` anti-replay + `redact.ts` + Valibot/errorHandler | **Completada en código** *(pendiente ejecución `:5437` con Docker encendido)* |
| **2.5.3 — Refactor Hexagonal/DDD Estricto & Finanzas** | `2.5.3a` Entidades `Entity<T>` + VOs; `2.5.3b` Repositorios Prisma y puertos limpios; `2.5.3c` Balance real editable (CRUD/movimientos), FX canónico por workspace, `BTC`/`ETH` cacheado, TNA `USDT`, `GET /copilot` puro, `CoverageAlert` reales, confirmación etapa, reset mensual | **Completada y verificada (`typecheck` + `build` + unit tests)** |
| **2.5.4 — Mobile / Web: Balance Editable & Seguridad Cliente** | `2.5.4a` des-hardcodear `cuentas`, `ingresos`, `libre`, `simulador`, `SavingsPlan`, `perfil`, `WorkspaceBar`; `2.5.4b` auth/email UI, biometría `AppState`, `apiClient` cookie Web + sync `AuthContext` + `AbortController` + `RootErrorBoundary` + `eas.json` HTTPS | **Completada y verificada (`typecheck` + `export:web`)** |
| **2.5.5 — Suite de Tests Completa & Docs Vivas** | `2.5.5a` unit tests DDD/seguridad/finanzas; `2.5.5b` suite `phase2-flows.test.ts` creada; `2.5.5c` `docs/02`, `03`, `06`, `07`, `09` actualizados | **Código & Docs listos** *(pendiente ejecutar `test:integration` + migraciones + smoke test al encender Docker Desktop)* |

---

## 3. Workstreams Técnicos

### Workstream 2.5.1 — Infraestructura, Prisma Dual, Neon y CI (Bloqueantes Críticos)

- [x] **Restaurar schema de logs y corregir `.gitignore` (`2.5.1a`):**
  - Cambiar `logs/` por `/logs/` en `.gitignore` para que Git no ignore `core/prisma/logs/schema.prisma`.
  - Recrear `core/prisma/logs/schema.prisma` (`AppLog` con `DIRECT_URL` y `output = "../../../node_modules/.prisma/logs-client"`) compatible con `core/src/infrastructure/prisma/logs-client.ts` y `AsyncBatchTransport.ts`.
- [ ] **Generar migraciones iniciales reales en `core/prisma/migrations/` y `core/prisma/logs/migrations/`** *(requiere Docker Desktop encendido en máquina local)*.
- [x] **Corregir caché FX y evitar explosión de escrituras/llamadas en Neon (`2.5.1b`):**
  - En `DolarApiProvider.ts`, evaluar `isFresh` usando `fetchedAt` / `createdAt` local (no `fechaActualizacion` upstream, que queda vieja fuera de horario bancario o fines de semana).
  - Deduplicar o hacer `upsert` en `fx_rates` en lugar de insertar 12 filas duplicadas por cada carga de dashboard.
  - Aplicar cooldown/throttle en `GET /api/fx/latest?refresh=true` y agregar bandera `isStale` / `isFallback` en el DTO (eliminar fallback silencioso a `'1600.000000'`).
- [x] **Corregir `HealthChecker` y `scale-to-zero` en Neon (`2.5.1c`):**
  - Separar `/api/health/live` (liveness sin tocar DBs) de `/api/health/ready`.
  - Omitir el ping (`SELECT 1`) a `logsPrisma` en `/api/health` cuando `LOG_TO_DB=false`, evitando despertar innecesariamente la DB de logs en Neon Free Tier.
- [x] **Endurecer esquema Prisma operacional (`core/prisma/schema.prisma`) (`2.5.1a`):**
  - Corregir `YieldProfile.annualNominalRate` a `Decimal(18, 6)` (cumpliendo `AGENTS.md §2`) y `YieldProfile.anchorBalance` a `Decimal(24, 8)` para soportar activos fraccionarios.
  - Agregar índices faltantes: `FinancialAccount(ownerUserId)`, `IncomeEvent(incomeSourceId)`, `IncomeEvent(workspaceId, status)`, `GoalContribution(userId)`, `AllocationRule(savingsPlanId, isActive)`, `RefreshToken(userId, revokedAt)`, `RefreshToken(expiresAt)`, `WorkspaceInvitation(invitedEmail, status)`.
  - Agregar índices parciales únicos (vía migración SQL) para garantizar 1 `AllocationRule` activa por `SavingsPlan` y 1 `Workspace` `PERSONAL` por `User`.
- [x] **Endurecer entorno, Docker y CI (`2.5.1d`):**
  - `back/src/config/env.ts`: exigir `CORS_ORIGINS` explícito en producción (sin fallback `localhost`), prohibir `JWT_SECRET === MASTER_ENCRYPTION_KEY`, validar longitud mínima de `JWT_SECRET` (`>= 64` bytes para `HS512`), exigir TLS en DBs productivas (`sslmode=require`), respetar `JWT_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS` y `COOKIE_SECRET`, y configurar `RATE_LIMIT_TRUST_PROXY` por número de hops.
  - `back/Dockerfile`: generar imagen multi-stage limpia sin `devDependencies` en `node_modules` de producción y añadir `HEALTHCHECK`.
  - `docker-compose.yml`: restringir puertos locales a `127.0.0.1:5436`.
  - `.github/workflows/ci.yml`: sumar verificación de migraciones Prisma, `pnpm audit` y validación de build Docker.

### Workstream 2.5.2 — Seguridad, Auth, Resend, Cookies Web y Criptografía

- [x] **Integrar Resend detrás de puerto `IEmailSender` (`2.5.2a`):**
  - Definir puerto `IEmailSender` en `core/src/modules/identity/domain/` (o `application/ports/`) con adaptador `ResendEmailSender` para producción y `ConsoleEmailSender` / `NoopEmailSender` para desarrollo y tests.
  - Flujo de **verificación de email** al registrarse (token de un solo uso con hash SHA-256 y expiración) bloqueando la aceptación de invitaciones `SHARED` hasta verificar email.
  - Flujo **"Olvidé mi contraseña"** (`POST /api/auth/forgot-password` + `POST /api/auth/reset-password`) con token de un solo uso, TTL corto (ej. 15–30 min) e invalidación de sesiones activas al resetear.
  - Flujo de **cambio de contraseña autenticado** (`POST /api/auth/change-password`) validando contraseña actual.
  - Envío de **invitaciones `SHARED`** por email con tokens de **128 bits** almacenados como hash SHA-256 (nunca 32 bits en texto plano) y rate limit dedicado en `POST /api/workspaces/invitations/accept`.
- [x] **Sesión Web (`HttpOnly` Cookie) y Hardening del Refresh Token (`2.5.2b`):**
  - Revisar el patrón de refresh/cookies implementado en **Kinesia Center** antes de bajar a código.
  - En Web, emitir y rotar el Refresh Token vía cookie `HttpOnly; Secure; SameSite` (y access token únicamente en memoria JS) + verificación de `Origin` / protección CSRF; en iOS/Android, continuar usando `expo-secure-store`.
  - Ejecutar la rotación de refresh token en `$transaction` atómica (`updateMany` con `where: { id, revokedAt: null }`, verificando `count === 1`).
  - Incorporar familia de tokens y distinguir motivo de revocación (`ROTATED` vs `LOGOUT`) para no disparar falsa revocación masiva ante reintentos post-logout.
  - Agregar limpieza periódica / bajo demanda de `refresh_tokens` expirados.
- [x] **Autorización, Passwords, Rate Limiting y RBAC `SHARED` (`2.5.2c`):**
  - Separar `ForbiddenError` (`403`) de `UnauthorizedError` (`401`) en `Errors.ts`, `workspaceAccess.ts`, `WorkspaceAppService.ts` y `errorHandler.ts`.
  - Agregar `maxLength(128)` en `LoginSchema.password` y `DeleteAccountSchema.password` para prevenir DoS por `scrypt`.
  - Añadir rate limiters dedicados en `/auth/register`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `/account/delete` y `/workspaces/invitations/accept`; key de login por `IP + email`.
  - Elevar costo de `scrypt` a `N >= 32768` (objetivo `131072` con `maxmem` explícito en `ScryptPasswordHasher`) y agregar verificación contra hash dummy cuando el email no exista (anti-timing oracle).
  - Incorporar `iss`, `aud` y `jti` en `JwtHs512Provider` y validar estado `ACTIVE` del usuario en rutas sensibles (`PATCH /api/auth/biometrics`, etc.).
  - En espacios `SHARED`: restringir a `OWNER` la gestión de miembros/invitaciones y la edición estructural del `SavingsPlan` / `AllocationRule`; permitir a `MEMBER` y `OWNER` operar el día a día (gastos, aportes, conciliaciones).
- [x] **Borrado seguro de cuenta (`deleteAccount`) (`2.5.2c`):**
  - Cambiar `AccountDeletionRequest.userId` y `GoalContribution.userId` a nullable con `onDelete: SetNull` para conservar el registro de auditoría legal anonimizado y no destruir aportes históricos en metas compartidas activas.
  - Transferir la titularidad (`ownerUserId`) de cuentas `WORKSPACE_SHARED` al miembro restante del workspace (en vez de borrarlas por cascada) y validar membresías dentro de la misma `$transaction`.
- [x] **Validación estricta Valibot y `errorHandler` (`2.5.2d`):**
  - Validar formato UUID en todos los IDs de `shared/src/contracts/income.ts` (`UpsertIncomeSourceSchema.id`, `RecordIncomeSchema.incomeSourceId`, etc.), límites numéricos positivos (`> 0` donde corresponda), dígitos máximos anti-overflow Postgres, y `maxLength` en arrays `projects`.
  - Mapear en `errorHandler.ts` los errores Prisma `P2023`, `P2025`, `P2003` y errores de JSON malformado (`SyntaxError` de `express.json`) a HTTP `400`/`404` sin filtrar detalles internos.
- [x] **Hardening de criptografía, CronGuard y redacción de logs (base lista para futuras integraciones) (`2.5.2d`):**
  - `AesGcmSecretCipher`: soporte de keyring multi-versión (`keyVersion`) en `decrypt()`, AAD (`setAAD`) vinculando `(workspaceId, connectorId, keyVersion)`, validación estricta de base64 (sin tolerar caracteres inválidos) y captura de fallos de descifrado sin exponer errores crudos como `500`.
  - `CronHttpGuard`: agregar store anti-replay de nonces/firmas dentro de la ventana de 5 min, acotar skew futuro máximo (ej. `<= 30s`), y capturar `rawBody` independientemente del `Content-Type`.
  - `redact.ts` + `AsyncBatchTransport`: preservar `Symbol`s internos de Winston (`Symbol.for('level')`, `Symbol.for('splat')`), redacción por patrón de clave sin límite de profundidad (con guardia anti-ciclos), redacción de query strings en `requestLogger.ts` y sanitización de `error.message` con backoff en fallos de escritura a DB.

### Workstream 2.5.3 — Refactor Hexagonal/DDD Estricto y Correcciones Financieras

- [x] **Completar Dominio Puro (`core/src/modules/*/domain/` y `shared-kernel/`) (`2.5.3a`):**
  - Crear entidades heredando de `Entity<T>` con invariantes y transiciones explícitas (`DomainError`):
    - `identity/domain/`: `User`, `Workspace`, `WorkspaceInvitation` (incluyendo `DECLINED` y `REVOKED`), `AccountDeletionRequest` (`REQUESTED -> PURGING -> COMPLETED | FAILED`).
    - `allocation/domain/`: `IncomeSource`, `IncomeEvent` (`DRAFT -> CONFIRMED -> ALLOCATED | CANCELLED`), `FreeSpendingBudget`, `SharedGoal`, `GoalContribution`.
    - `portfolio/domain/`: `FinancialAccount`, `YieldProfile`, `AssetHolding`.
  - Crear Value Objects en `core/src/shared-kernel/`: `Percentage`, `ExchangeRate`, `DateAR`, `EncryptedSecret`.
  - Eliminar aceptación de `number` JS en firmas públicas de `Money` y `AllocationRule`; capturar `DecimalError` en calculadoras puras convirtiéndolo a `ValidationError`.
  - Quitar importación de DTOs de `@ahorroapp/shared` dentro de `CoverageAlertEvaluator.ts` y mover `ApiError` fuera de `shared-kernel/`.
- [x] **Extraer Puertos y Repositorios Prisma (Cero `AppPrismaClient` en AppServices) (`2.5.3b`):**
  - Mover todos los puertos (`IFxRateProvider`, `ICryptoPriceProvider`, `IEmailSender`, `IPasswordHasher`, `IJwtProvider`, `ISecretCipher`) e interfaces de repositorio (`IUserRepository`, `IWorkspaceRepository`, `IRefreshTokenRepository`, `IIncomeRepository`, `IFreeSpendingRepository`, `IPortfolioRepository`) al dominio/aplicación.
  - Implementar todos los adaptadores concretos en `core/src/infrastructure/repositories/` con transacciones explícitas (Unit of Work / atomic updates para evitar TOCTOU y lost updates).
  - Dejar de exportar `prisma` y `logsPrisma` desde `core/src/index.ts` y `container.ts` público.
  - Ejecutar validación Valibot (`safeParse`) también en la entrada de los AppServices (`AGENTS.md §4`).
- [x] **Balance Real Editable y Correcciones Financieras (`2.5.3c`):**
  - **CRUD completo y movimientos de cuentas:** editar nombre/institución/moneda/liquidez/visibilidad/TNA, archivar/eliminar cuentas, registrar ajustes manuales y transferencias generales entre cuentas con historial de conciliación/movimientos (`BalanceReconciliation` / `AccountMovement`), sin exigir imputación obligatoria de gastos diarios.
  - **FX canónico configurable por Workspace:** agregar preferencia en `Workspace` / `SavingsPlan` (default `MEP` para patrimonio y fondo de emergencia; `CRYPTO` para `USDT`; `OFICIAL` u override manual para liquidación de ingresos USD `HOURLY_POOL`). Eliminar truncamientos prematuros (`.toFixed(2)`) antes de calcular.
  - **Cripto real:** implementar `ICryptoPriceProvider` cacheado (60 min) para valuar `BTC` y `ETH` en USD/ARS (nunca `0.00`) y habilitar `YieldProfile` (TNA diaria) en cuentas `USDT`.
  - **Copilot puro + Alertas reales + Etapas confirmadas:**
    - `GET /copilot` debe ser **100% lectura pura** (sin mutar `SavingsPlan.stage`), aislando cuentas `PRIVATE_TO_OWNER` en workspaces `SHARED`.
    - Reparar las 3 `CoverageAlert`: evaluar alertas sobre la etapa vigente sin mutarla previamente y calcular variación real del dólar a 30 días desde `fx_rates`.
    - Crear endpoint explícito `POST /api/workspaces/:workspaceId/savings-plan/stage` para confirmar la transición de etapa sugerida por alerta (manteniendo alerta automática si el colchón cae `< 80%`).
  - **Fechas UTC-3, `FreeSpendingBudget` y redondeo exacto:**
    - Corregir parsing de fechas ISO `YYYY-MM-DD` en `DateAR` para evitar el desplazamiento `-3h` al día/mes anterior.
    - Respetar la moneda configurada del `FreeSpendingBudget` (eliminar `'ARS'` hardcodeado), resetear a `0` al cambiar de mes, actualizar saldo restante de forma atómica, y no crear `QuickExpense` con monto negativo al conciliar hacia arriba.
    - Corregir residuo de redondeo en `AllocationRule` cuando `savingsPct = 0` (evitar `-0.01`).
    - Completar soporte de eliminación/edición de fuentes de ingreso, gastos rápidos, metas e invitaciones (listar/revocar).

### Workstream 2.5.4 — Mobile / Web: Balance Real Editable y Seguridad Cliente

- [x] **Des-hardcodear flujos MVP y habilitar edición real del balance (`2.5.4a`):**
  - `cuentas.tsx`: selector completo de institución, moneda (`ARS`/`USD`/`USDT`/`BTC`/`ETH`), liquidez de emergencia, visibilidad (`PRIVATE_TO_OWNER`/`WORKSPACE_SHARED`), edición/archivado de cuentas, conciliación actualizando saldo + TNA + registro de movimiento/transferencia, detalle de aportes a `SharedGoal` (`POST /goals/:goalId/contributions`) y listado de historial.
  - `ingresos.tsx`: soportar creación y edición de fuentes `FIXED` y `HOURLY_POOL` con editor dinámico de grilla de proyectos (eliminar *Pool Geiko* hardcodeado), selector entre múltiples fuentes, cotización en vivo desde `GET /api/fx/latest` (eliminar `'1618'` hardcodeado), y resetear `selectedSourceId` al cambiar de workspace.
  - **Gestión del `SavingsPlan` en `(tabs)`:** modal/edición para regla porcentual, moneda, meta de colchón, FX canónico del workspace y confirmación explícita de cambio de etapa desde el dashboard Copiloto.
  - **Workspace switcher global (`WorkspaceBar.tsx`):** visible en las tabs principales cuando exista más de un workspace, indicando claramente si se opera en `PERSONAL` o `SHARED`.
  - `libre.tsx`: usar `data.currency` real, normalizar coma decimal (`,`), y mostrar estados de carga y error.
  - `simulador.tsx` & `CompoundChartSvg.tsx`: precargar defaults desde el plan y FX reales del workspace, usar parsing decimal seguro con coma (`,`), limpiar código muerto/duplicado del SVG y agregar etiquetas/ejes.
  - `perfil.tsx` & `(auth)/*`: flujos de verificación de email, "Olvidé mi contraseña" y cambio de contraseña; estados loading/disabled anti-doble-submit en todos los botones; botón Cancelar en `deleteAccount`; biometría verificando `isEnrolledAsync()` + re-bloqueo por `AppState` al volver de background; limpiar estado efímero (`generatedCode`) al cambiar de workspace.
- [x] **Seguridad y robustez del cliente (`apiClient`, `AuthContext`, `eas.json`) (`2.5.4b`):**
  - Migrar refresh Web a cookie `HttpOnly` (`credentials: 'include'` en Web + header Bearer solo con access token en memoria; `expo-secure-store` en nativo) alineado con el patrón revisado de **Kinesia Center**.
  - Conectar fallo de refresh en `apiClient.ts` con `AuthContext` para redirigir limpiamente a login en vez de dejar al usuario atrapado en `(tabs)` con errores `401`.
  - Añadir `AbortController` timeout en `tryRefreshAccessToken()`, no limpiar tokens ante errores transitorios de red en cold-start, bloquear render de `(tabs)` mientras `loadingSession === true`, agregar `RootErrorBoundary` y eliminar `useMutation.ts` muerto.
  - Exigir HTTPS en `EXPO_PUBLIC_API_URL` en producción (`apiClient.ts`), configurar `EXPO_PUBLIC_API_URL` en `eas.json` y `extra.eas.projectId` + restricción cleartext en `app.config.ts`.

### Workstream 2.5.5 — Suite de Tests Completa y Documentación Viva

- [x] **Tests unitarios ampliados (`tests/unit/`) (`2.5.5a`):**
  - Entidades DDD nuevas, VOs (`DateAR`, `Money`, `Percentage`, `ExchangeRate`, `EncryptedSecret`), `AllocationRule`, `CoverageAlertEvaluator`, `DolarApiProvider`, `AesGcmSecretCipher`, `CronGuard`, `redact.ts` y regresiones financieras (`tests/unit/security-hardening.test.ts`, `tests/unit/domain-financial-fixes.test.ts`, `tests/unit/dolar-api-provider.test.ts`).
- [x] **Suite de integración escrita en `tests/integration/phase2-flows.test.ts` (`2.5.5b`):**
  - Cubre Auth Web Cookies (`HttpOnly`, rotación atómica/replay/logout, verify-email, change-password), aislamiento `PRIVATE_TO_OWNER` y RBAC `OWNER` vs `MEMBER` en `SHARED`, cuentas `ARS`/`USDT`/`BTC`, movimientos/transferencias/conciliación, `HOURLY_POOL` con fecha `YYYY-MM-DD` UTC-3, `FreeSpendingBudget`, confirmación de etapa y `deleteAccount` seguro.
- [ ] **Ejecutar migraciones reales y `pnpm test:integration` contra PostgreSQL (`:5437`) + smoke test en vivo (`dev:back` + `dev:web`)** *(bloqueado localmente mientras Docker Desktop esté apagado)*.
- [x] **Actualización documental viva (`AGENTS.md §5`) (`2.5.5c`):**
  - Sincronizados `docs/02-modelo-de-dominio-ddd.md`, `docs/03-maquinas-de-estado.md`, `docs/06-conectores-y-seguridad.md`, `docs/07-esquema-de-datos-conceptual.md` y `docs/09-manual-de-usuario-base.md`.

---

## 4. Definition of Done (Fase 2.5)

1. `pnpm db:generate`, `pnpm db:generate:logs`, `pnpm build`, `pnpm typecheck`, `pnpm test:unit` y `pnpm test:integration` (contra PostgreSQL `:5437` con migraciones reales aplicadas) pasan al 100% en local y en CI.
2. `back/Dockerfile` construye imagen de producción limpia sin errores y `GET /api/health/live` + `/api/health/ready` respetan el *scale-to-zero* de Neon.
3. Flujos completos de **Auth + Resend + Cookie `HttpOnly` Web + `SecureStore` Nativo + RBAC `SHARED` + `deleteAccount` seguro** verificados mediante tests de integración.
4. En **Expo Web** y **dispositivo móvil**, un usuario puede registrar y editar cuentas reales (`ARS`/`USD`/`USDT`/`BTC`/`ETH`), liquidar ingresos (`FIXED` o `HOURLY_POOL` customizable), ver su balance real consolidado con FX real y operar *Gasto Libre* sin ningún dato hardcodeado.
