# Estado Actual, Avances y Próximos Pasos — AhorroApp

> **Última actualización:** 2026-12-16
> **Rama activa:** `dev` (`origin/dev` en `MAlejoM/AhorroApp`, base de código en `75b9772`)
> Documento vivo para seguimiento técnico y gestión en **Notion**. Resume exactamente qué se construyó, qué fue auditado y verificado, qué brechas faltan cerrar y cuál es el orden recomendado para continuar.

---

## 1. Fotografía Ejecutiva del Proyecto

| Fase | Estado Actual | Resumen |
|---|---|---|
| **Fase 0 — Fundación Documental y DDD** | **100% Completada** | Visión, DDD, 6 máquinas de estado, C4, esquema ER, seguridad, compliance stores, manual base, 3 ADRs y hojas de ruta de Fases 1–5. |
| **Fase 1 — Scaffolding e Infraestructura Base** | **Implementada (pendiente restaurar `logs/schema.prisma` + migraciones)** | Monorepo `pnpm 12` (5 paquetes), Prisma dual (`ahorroapp` + `ahorroapp_logs`, aunque `core/prisma/logs/schema.prisma` quedó excluido por `.gitignore`), `Money` (`decimal.js`), `Dates` UTC-3, `AES-256-GCM`, `CronHttpGuard`, `AsyncBatchTransport`, Docker Compose, Husky y CI. |
| **Fase 2 — MVP Core ("Pagate a vos mismo primero")** | **Implementada (auditoría 2026-12-16 detectó brechas críticas -> ver Fase 2.5)** | Auth `scrypt` + JWT `HS512`, `Delete Account`, Workspaces `PERSONAL`/`SHARED`, motor `HOURLY_POOL` + `SavingsPlanStage`, Presupuesto Libre dual, FCI TNA diario, `DolarApi`, Simulador SVG y 6 tabs Expo. |
| **Fase 2.5 — Hardening de Seguridad, Refactor Hexagonal/DDD y Balance Real Editable** | **Código y Docs Completados (pendiente Docker `:5437` para migraciones e integración)** | Restaura `logs/schema.prisma`, endurece Auth (Resend, cookie `HttpOnly` Web, refresh atómico, RBAC `SHARED`, `deleteAccount` seguro), completa DDD/repositorios al 100%, corrige valuación FX/cripto/alertas, des-hardcodea pantallas para balance real editable y sincroniza docs vivas. Ver [Fase 2.5](./fases/fase-2.5-hardening-mvp.md). |
| **Fase 3 — Conectores Híbridos y Smart Import** | **En pausa (pendiente investigar APIs disponibles tras cerrar Fase 2.5)** | Documentada para futura evaluación; se retomará una vez relevadas las APIs reales disponibles para brokers/billeteras. |
| **Fase 4 — QA en Pareja y Tiendas (Play/App Store)** | **Documentada (Resumen listo)** | Pendiente ejecución de QA real, assets, web legal, prueba cerrada Google Play (12 testers / 14 días) y TestFlight. |
| **Fase 5 — Evolución y Comercialización** | **Documentada (Resumen listo)** | OAuth social (Google + Apple), notificaciones push, reportes PDF, IAP/RevenueCat y Data Room para venta. |

### Estado Actual de Calidad y Verificación (Verificado tras cierre de Fase 2.5 en código)
- **Prisma Generate (`pnpm prisma:generate`):** **OK** (esquema operacional + `logs/schema.prisma` restaurado).
- **Compilación y Typecheck (`pnpm build` + `pnpm typecheck`):** **0 errores** en los 5 paquetes (`shared`, `core`, `back`, `mobile`, `tests`).
- **Tests unitarios (`pnpm test:unit`):** ejecutados en Vitest tras los cambios de Fase 2.5 (ver resultado más reciente en el cierre de sesión).
- **Compilación Expo Web (`pnpm export:web`):** **OK (`Exported: dist`)** — 20 rutas estáticas generadas con NativeWind v4 + `react-native-svg` + `@ahorroapp/shared`.
- **Tests de integración y migraciones (`pnpm test:integration` / `prisma migrate dev`):** suite [phase2-flows.test.ts](../tests/integration/phase2-flows.test.ts) + [health.test.ts](../tests/integration/health.test.ts) implementada; **pendiente de ejecución real contra Postgres `:5437` por Docker Desktop apagado en esta máquina**.

### Historial de Commits Recientes en `dev`
1. `d65930f` — `chore: initialize Phase 0 architecture, DDD model, and roadmap docs`
2. `674aa9c` — `docs: add Phase 1 scaffolding technical specification and sync architecture decisions`
3. `87d8bce` — `fase1`
4. `75b9772` — `fase 2`

---

## 2. Detalle Completo de Avances Realizados

### 2.1. Fase 0 — Documentación Arquitectónica y Hoja de Ruta
Se construyó toda la base documental en Markdown compatible con Notion:
- Raíz: `README.md`, `AGENTS.md`, `.gitignore`.
- Arquitectura y producto: `docs/01-vision-y-producto.md`, `docs/02-modelo-de-dominio-ddd.md`, `docs/03-maquinas-de-estado.md`, `docs/04-arquitectura-y-stack.md`, `docs/05-infraestructura-y-costos.md`, `docs/06-conectores-y-seguridad.md`, `docs/07-esquema-de-datos-conceptual.md`, `docs/08-compliance-play-store-app-store.md`, `docs/09-manual-de-usuario-base.md`.
- ADRs: `ADR-001` (Monorepo + Expo), `ADR-002` (Neon + Cron HTTP vs `pg-boss`), `ADR-003` (Conectores híbridos en 3 niveles sin scraping).
- Especificaciones por fase: `docs/ROADMAP.md` y `docs/fases/fase-1-scaffolding.md` hasta `fase-5-evolucion-y-venta.md`.

### 2.2. Fase 1 — Columna Vertebral del Monorepo e Infraestructura
- **Monorepo `pnpm 12`:** configuración con `nodeLinker: hoisted`, `shamefullyHoist: true` y `allowBuilds` en `pnpm-workspace.yaml` para compatibilidad total entre Expo Metro y Prisma.
- **Paquete `@ahorroapp/shared`:** constantes de moneda (`ARS`, `USD`, `USDT`, `BTC`, `ETH`) con escalas (`2` fiat, `6` stablecoin, `8` crypto), esquemas Valibot y contratos compartidos sin Node ni Prisma.
- **Paquete `@ahorroapp/core`:**
  - `shared-kernel`: `Entity`, `ValueObject`, `Money` (respaldado por `decimal.js`, prohíbe operar monedas distintas sin conversión explícita y normaliza `-0`), `Dates` (zona horaria fija `America/Argentina/Buenos_Aires` UTC-3) y jerarquía `Errors`.
  - Prisma dual: `core/prisma/schema.prisma` (operacional) y `core/prisma/logs/schema.prisma` (cliente generado en `.prisma/logs-client` con `DIRECT_URL` listo para Neon).
  - Seguridad y logging: `AesGcmSecretCipher` (IV aleatorio de 12 bytes + authTag de 16 bytes), `redactSensitiveData` y `AsyncBatchTransport` estrictamente *event-driven* (solo programa flush si el buffer tiene logs reales, permitiendo `scale-to-zero` en Neon Free Tier).
- **Paquete `@ahorroapp/back`:** Express 4, `helmet`, `cors`, `express-rate-limit`, `CronHttpGuard` (HMAC-SHA256 + anti-replay <= 300s + `rawBody`), `GET /api/health` verificando ambas BDs, `Dockerfile` multi-stage Node 22-alpine.
- **Docker, Calidad y CI:** `docker-compose.yml` (`:5436`), `docker-compose.test.yml` (`:5437` `tmpfs`), Husky (`pre-commit` y `pre-push`) y `.github/workflows/ci.yml`.
- **Auditoría Fase 1 (7 hallazgos resueltos):** compatibilidad `pnpm 12` (`pnpm-workspace.yaml`), dependencia `query-string` en Expo Web, interfaz `ILogger` para desacoplar `back/` de `winston`, colisión de propiedad `closed` en `AsyncBatchTransport`, manejo de strings inválidos y `-0` en `Money`, validación hexadecimal estricta en `CronHttpGuard` / `MASTER_ENCRYPTION_KEY`, y manejo de `204` en `apiClient`.

### 2.3. Fase 2 — MVP Core ("Pagate a vos mismo primero")
- **Identidad, Crypto-Agility Post-Cuántica y Compliance (`AuthAppService` / `AuthController`):**
  - `ScryptPasswordHasher` nativo de `node:crypto` (`scrypt$v1$16384$8$1$...`, 0 binarios nativos, *memory-hard* y `128-bit` quantum-safe con soporte `needsRehash`).
  - `JwtHs512Provider` (`HS512`, access token `15m`) + Refresh Tokens 256-bit con hash SHA-256 en DB y detección de reuso.
  - Desbloqueo biométrico local (`expo-local-authentication`) + toggle persistido (`PATCH /api/auth/biometrics`).
  - Eliminación de cuenta in-app obligatoria (`POST /api/account/delete`) con re-autenticación por contraseña y purga transaccional.
- **Workspaces y Pareja (`WorkspaceAppService` / `WorkspaceController`):**
  - `Workspace PERSONAL` creado automáticamente al registrarse.
  - Creación de `Workspace SHARED`, invitaciones con código corto (TTL 72h), aceptación verificada por email, metas compartidas (`SharedGoal`) y aportes por miembro (`GoalContribution`).
  - Privacidad estricta: cuentas `PRIVATE_TO_OWNER` filtradas por `ownerUserId`.
- **Motor de Ingresos y Reglas por Etapas (`IncomeAllocationAppService` / `IncomeController`):**
  - Fuentes `FIXED` y `HOURLY_POOL` (grilla de proyectos del equipo en USD/h, % comisión comercial, % retención/reinversión empresarial, horas trabajadas y override manual de tipo de cambio).
  - Validado contra el caso real: 133h (`USD 20.16/h` bruto -> `-1.5%` = `USD 19.86/h` -> `-10%` reinversión -> `USD 625.45` en 35h / `USD 670.12` en 37.5h a dólar `$1.618`) y contador histórico acumulado de **Fondo Reinvertido Empresa**.
  - Máquina de estados `SavingsPlan` (`ONBOARDING` -> `BUILDING_EMERGENCY_FUND` -> `DIVERSIFYING` -> `WEALTH_GROWTH`, con retroceso automático si el colchón líquido cae debajo del 80%) y `AllocationRule` (suma exacta `100%` sin pérdida de centavos).
- **Presupuesto Libre Sin Culpa (`FreeSpendingController` + `FreeSpendingCalculator`):**
  - Modo Dual Sin Fricción: **gasto rápido en 2 toques** (`POST /free-spending/expenses`) **o** **ajuste semanal de saldo real restante** (`POST /free-spending/reconcile`).
  - Cálculo de **Disponible Hoy** y **Cuota Semanal** en zona horaria `America/Argentina/Buenos_Aires`.
- **Cuentas FCI TNA + FX Híbrido (`PortfolioFxAppService` / `PortfolioController`):**
  - Devengamiento diario compuesto (`YieldCalculator`) desde `anchorBalance` + `anchorDate` con botón de conciliación en 1 toque (`POST /accounts/:accountId/reconcile`).
  - `DolarApiProvider` (`OFICIAL`, `MEP`, `CCL`, `CRYPTO`) con caché de 60 minutos en PostgreSQL (`fx_rates`) y fallback offline automático.
  - Alertas tempranas (`CoverageAlertEvaluator`): meta de colchón completada, reserva < 80% y cobertura cambiaria (TNA mensual vs variación del dólar).
- **Simulador Interactivo y UI Multiplataforma (`mobile/`):**
  - `calculateCompoundProjection` en `@ahorroapp/shared` + gráfico de barras apiladas `CompoundChartSvg` sobre `react-native-svg`.
  - Pantallas Expo Router: `(auth)/login`, `(auth)/register`, `(auth)/onboarding` (perfiles *Inversor 20/15/65* y *Orden Simple 50/30/20*) y 6 tabs (`Copiloto`, `Libre`, `Ingresos`, `Cuentas`, `Simulador`, `Perfil`).
- **Auditoría Fase 2 (9 hallazgos críticos/altos/medios corregidos):**
  1. Fix IDOR en `upsertIncomeSource` (verificación explícita de `workspaceId` antes de actualizar) + validación de fechas inválidas en `occurredAt`.
  2. Conversión explícita de reserva líquida a `USD` cuando `SavingsPlan` está en `USD` (evita `CURRENCY_MISMATCH`) y respeto de `CURRENCY_SCALES` (hasta 8 decimales) en `mapAccount`.
  3. Tolerancia a inputs parciales (`""`, `"."`, `"12,5"`, negativos) en `calculateCompoundProjection` del Simulador.
  4. Validación UUID v4 estricta con HTTP `400` (`ValidationError`) en `requireParam`.
  5. Validación de `targetDate` inválida en `createSharedGoal`.
  6. Mapeo de colisión única Prisma (`P2002`) a HTTP `409 Conflict` en `errorHandler`.
  7. Reactividad de `useApi` al cambiar entre workspaces (`Personal` <-> `Pareja`).
  8. Toggle real de biometría (`PATCH /api/auth/biometrics`) conectado en Perfil.
  9. Suite de regresiones (`tests/unit/audit-regressions.test.ts` y casos extra en `yield-and-projection.test.ts`).

---

## 3. Hallazgos de Auditoría Integral (2026-12-16) y Decisiones `/grill-me`

Además de las migraciones y pruebas en vivo pendientes, la auditoría profunda sobre arquitectura, seguridad, dominio financiero, app móvil y cobertura de tests detectó brechas que bloquean el uso real y el despliegue seguro:

### 3.1. Brechas Detectadas en la Auditoría
1. **Infraestructura y Neon Free Tier (Crítico):**
   - `.gitignore` (`logs/`) excluyó `core/prisma/logs/schema.prisma` y no existen migraciones en `core/prisma/migrations/`.
   - `DolarApiProvider` valida frescura contra `fechaActualizacion` del proveedor externo (vieja noches/fines de semana) y `getCopilotSummary` dispara 3 llamadas HTTP y 12 inserts duplicados en `fx_rates` por carga del dashboard.
   - `HealthChecker` pinguea `logsPrisma` en cada `/api/health` incluso con `LOG_TO_DB=false`, despertando Neon innecesariamente.
2. **Seguridad, Auth y Espacios Compartidos (Alto):**
   - Rotación de refresh token con race condition (no transaccional) y falso positivo post-logout que revoca todas las sesiones; autorización lanza `401` (`UnauthorizedError`) en lugar de `403` (`ForbiddenError`).
   - Faltan verificación de email, flujo de recuperación/cambio de contraseña, `maxLength` en `LoginSchema`/`DeleteAccountSchema` (DoS por `scrypt`), rate limiters dedicados en `register`/`refresh`/`deleteAccount`/`invitations/accept` y códigos `SHARED` de 128 bits hasheados.
   - `GET /copilot` mezcla cuentas `PRIVATE_TO_OWNER` al calcular y persistir `savingsPlan.stage` del espacio `SHARED`; cualquier `MEMBER` puede editar reglas estructurales; `deleteAccount` destruye su propio `AccountDeletionRequest`, aportes `GoalContribution` y cuentas `WORKSPACE_SHARED` por `ON DELETE CASCADE`.
   - Para futuras integraciones: `AesGcmSecretCipher` ignora `keyVersion` y carece de AAD; `CronHttpGuard` permite replay dentro de los 5 min; `redact.ts` pierde `Symbol`s de Winston y corta en profundidad 6.
3. **Arquitectura Hexagonal/DDD y Dominio Financiero (Alto):**
   - Los 4 `AppService` inyectan `AppPrismaClient` directamente (sin repositorios ni `Entity<T>` para la mayoría de agregados) y `core/index.ts` exporta `prisma`.
   - Las 3 `CoverageAlert` son código muerto (siempre `[]`); se mezcla `MEP` y `OFICIAL` en el cálculo de fondo de emergencia; `BTC`/`ETH` valúan en `0.00` y `USDT` ignora TNA; fechas `YYYY-MM-DD` se desplazan al mes anterior en UTC-3; `FreeSpendingBudget` hardcodea `'ARS'` y crea `QuickExpense` negativos al conciliar hacia arriba.
4. **App Móvil y Tests (Alto):**
   - Pantallas clave tienen datos personales hardcodeados (*Pool Geiko*, dólar `1618`, Mercado Pago `ARS` fijo), falta edición de `SavingsPlan` post-onboarding y UI de aportes a metas; `apiClient` cae a `http://localhost:3001` y desincroniza sesión cuando falla el refresh.
   - **0 tests** para `AuthAppService`, `deleteAccount`, aislamiento `SHARED`, `IncomeAllocationAppService`, `PortfolioFxAppService`, controladores HTTP o repositorios contra PostgreSQL real.

### 3.2. Decisiones Cerradas en `/grill-me` (Hoja de Ruta Fase 2.5)
Todas las definiciones funcionales, de seguridad y arquitectura quedaron documentadas en detalle en [Fase 2.5 — Hardening, Refactor Hexagonal/DDD y Balance Real Editable](./fases/fase-2.5-hardening-mvp.md):
- **Prioridad:** Cerrar **Fase 2.5** completa antes del deploy online; **Fase 3 queda en pausa** mientras se investigan las APIs disponibles.
- **Auth & Email:** Integrar **Resend** (`IEmailSender`) para verificación de email, olvido/cambio de contraseña e invitaciones `SHARED` (128 bits SHA-256); usar **cookie `HttpOnly; Secure` en Web** (access token en memoria; `expo-secure-store` en nativo), tomando el patrón de **Kinesia Center** como referencia de diseño para endurecer el flujo de refresh.
- **Espacios `SHARED` y Borrado:** Aislar `PRIVATE_TO_OWNER` de métricas compartidas, reservar gestión de miembros y edición de `SavingsPlan` al `OWNER`, anonimizar `AccountDeletionRequest`/`GoalContribution` al borrar cuenta y transferir `WORKSPACE_SHARED` al miembro restante.
- **Balance Real Editable y Reglas:** CRUD completo y movimientos/transferencias entre cuentas sin obligar a imputar cada gasto diario; FX canónico por workspace (default `MEP`, `CRYPTO` en `USDT` con TNA, precio cacheado para `BTC`/`ETH` y las 3 alertas activas); `FreeSpendingBudget` con reset mensual a `0` y etapas del plan confirmadas por el usuario (`GET /copilot` 100% lectura pura).
- **Infra y DDD:** Mantener Prisma dual + Neon + Fly.io + Cloudflare Pages, y completar refactor Hexagonal/DDD estricto (entidades `Entity<T>`, VOs, puertos y repositorios Prisma).

---

## 4. Con Qué Deberíamos Seguir (Hoja de Acción Priorizada)

### Paso Siguiente Inmediato — Prioridad 1: Cierre operativo de Fase 2.5 (con Docker Desktop encendido)
Toda la implementación de **2.5.1 a 2.5.5** en código y documentación ya fue completada en `dev`. Resta únicamente la validación contra PostgreSQL real cuando enciendas Docker Desktop:
1. Iniciar **Docker Desktop** y levantar bases (`pnpm db:up` y `pnpm test:db:up`).
2. Generar migraciones iniciales reales: `pnpm prisma:migrate` y `pnpm prisma:migrate:logs`.
3. Ejecutar `pnpm test:integration` (`health.test.ts` + `phase2-flows.test.ts`) contra `:5437`.
4. Correr smoke test en vivo (`pnpm dev:back` + `pnpm dev:web` / Expo Go).

### Prioridad 2: Despliegue Gratuito Costo \$0 para QA Real en Pareja
Una vez cerrada y verificada la Fase 2.5, dejar la app online para uso diario real:
1. Crear 2 bases en **Neon Free Tier** (`ahorroapp` y `ahorroapp_logs`) y aplicar `pnpm prisma:deploy` con `DIRECT_URL`.
2. Desplegar `back/` (Docker) en **Fly.io** (o VPS propio) con variables productivas (`MASTER_ENCRYPTION_KEY`, `JWT_SECRET`, `COOKIE_SECRET`, `RESEND_API_KEY`, `CRON_SECRET`).
3. Desplegar `mobile/dist` (generado por `pnpm export:web`) en **Cloudflare Pages** (idealmente bajo dominio propio `app.tudominio` / `api.tudominio` para cookies `HttpOnly` first-party y Resend).
4. Generar el primer build Android **`.apk` (`eas build -p android --profile preview`)** para instalar directo en el teléfono sin pasar todavía por Play Store.

### Prioridad 3: Investigación de APIs y Fase 3 — Conectores Híbridos y Smart Import *(En Pausa)*
Se retomará una vez validado el uso real de Fase 2.5 e investigadas las APIs disponibles ([fase-3-conectores-smart-import.md](./fases/fase-3-conectores-smart-import.md)):
1. Relevar acceso real a APIs Read-Only disponibles (Binance, PPI u otras plataformas locales) y formatos de extractos/capturas.
2. Ejecutar **`/grill-me` técnico de Fase 3** para cerrar restricciones IP, proveedor OCR/IA y bucket privado en **Cloudflare R2**.
3. Implementar conectores Nivel 1 + Cron HTTP cada 6–12 hs y Nivel 3 (`SmartImportJob` con revisión humana obligatoria) + tests contractuales con fixtures HTTP reales.

### Prioridad 4: Fase 4 — QA Formal y Publicación en Play Store / App Store
1. Definir si las cuentas de tiendas serán **personales independientes** (Google Play USD 25 + Apple Developer USD 99/año) o de **organización**.
2. **Anticipar el cuello de botella de Google Play Personal:** si usás cuenta personal de Google Play, iniciar el track de **Prueba Cerrada con 12 testers durante 14 días continuos** apenas arranque la Fase 4.
3. Preparar cuenta demo `reviewer@ahorroapp.demo`, Política de Privacidad, URL pública de eliminación de cuenta en Cloudflare Pages, TestFlight iOS y envíos EAS (`eas submit`).

### Prioridad 5: Fase 5 — Evolución y Comercialización
1. Agregar Google Sign-In + **Sign in with Apple** (obligatorio en iOS cuando hay login social).
2. Notificaciones push (cobro mensual, alerta de tasa FCI vs dólar, metas alcanzadas) y reportes PDF exportables.
3. Evaluar suscripciones Pro (RevenueCat / IAP), vinculación opcional gasto-por-cuenta / división en grupo para público general y migración opcional a VPS si supera límites Free Tier.

---

## 5. Prerrequisitos y Cuentas en Manos del Usuario

| Recurso / Cuenta | Costo | Cuándo se necesita |
|---|---|---|
| **Docker Desktop encendido (Windows / Mac)** | \$0 | **Ya mismo (Prioridad 1 — Fase 2.5)** para migraciones y tests de integración locales |
| **Resend (Free Tier — 3.000 emails/mes)** | \$0 | **Prioridad 1 / 2 (Fase 2.5)** para verificación de email, reset de clave e invitaciones |
| **Neon PostgreSQL (Free Tier)** | \$0 | **Prioridad 2** (entorno remoto `dev`/`tst`/`prd`) |
| **Cloudflare (Pages + DNS)** | \$0 | **Prioridad 2** (Web HTTPS y R2 en Fase 3) |
| **Fly.io / Render / VPS propio (Docker)** | \$0 – \$5/mes | **Prioridad 2** (hosting público del backend Express) |
| **Dominio propio *(Opcional recomendado)*** | ~\$10/año | **Prioridad 2** (cookies `HttpOnly` first-party en Web y dominio verificado en Resend) |
| **Expo / EAS Account** | \$0 (Free Tier) | **Prioridad 2 / 4** (`.apk` preview y builds `.aab`/`.ipa`) |
| **Google Play Console** | USD 25 (único pago) | **Prioridad 4** |
| **Apple Developer Program** | USD 99 / año | **Prioridad 4** (TestFlight externo + App Store) |
| **Binance & PPI API Keys (Read-Only)** | \$0 | **Prioridad 3 (En pausa)** — cuando se releven APIs disponibles para Fase 3 |
