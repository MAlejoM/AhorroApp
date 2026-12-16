# Estado Actual, Avances y Próximos Pasos — AhorroApp

> **Última actualización:** 2026-12-16
> **Rama activa:** `dev` (`origin/dev` en `MAlejoM/AhorroApp`, commit `75b9772`)
> Documento vivo para seguimiento técnico y gestión en **Notion**. Resume exactamente qué se construyó, qué fue auditado y verificado, qué brechas faltan cerrar y cuál es el orden recomendado para continuar.

---

## 1. Fotografía Ejecutiva del Proyecto

| Fase | Estado Actual | Resumen |
|---|---|---|
| **Fase 0 — Fundación Documental y DDD** | **100% Completada** | Visión, DDD, 6 máquinas de estado, C4, esquema ER, seguridad, compliance stores, manual base, 3 ADRs y hojas de ruta de Fases 1–5. |
| **Fase 1 — Scaffolding e Infraestructura Base** | **100% Implementada y Auditada** | Monorepo `pnpm 12` (5 paquetes), Prisma dual (`ahorroapp` + `ahorroapp_logs`), `Money` (`decimal.js`), `Dates` UTC-3, `AES-256-GCM`, `CronHttpGuard`, `AsyncBatchTransport` event-driven, Docker Compose, Husky y CI. |
| **Fase 2 — MVP Core ("Pagate a vos mismo primero")** | **Implementada y Auditada (Pendiente DB en vivo + QA)** | Auth `scrypt` + JWT `HS512`, `Delete Account` in-app, Workspaces `PERSONAL`/`SHARED`, motor `HOURLY_POOL` + `SavingsPlanStage`, Presupuesto Libre dual, FCI TNA diario, `DolarApi`, Simulador SVG (`react-native-svg`) y 6 tabs Expo. |
| **Fase 3 — Conectores Híbridos y Smart Import** | **Documentada (Resumen listo para `/grill-me`)** | Pendiente diseño detallado e implementación de Binance/PPI Read-Only, Cron HTTP y Smart Import en Cloudflare R2. |
| **Fase 4 — QA en Pareja y Tiendas (Play/App Store)** | **Documentada (Resumen listo)** | Pendiente ejecución de QA real, assets, web legal, prueba cerrada Google Play (12 testers / 14 días) y TestFlight. |
| **Fase 5 — Evolución y Comercialización** | **Documentada (Resumen listo)** | OAuth social (Google + Apple), notificaciones push, reportes PDF, IAP/RevenueCat y Data Room para venta. |

### Estado Actual de Calidad y Verificación (Verificado tras último cambio en `75b9772`)
- **Typecheck completo (`pnpm typecheck`):** **0 errores** en los 5 paquetes (`shared`, `core`, `back`, `mobile`, `tests`).
- **Compilación (`pnpm build`):** **OK** (`shared`, `core`, `back`).
- **Tests unitarios (`pnpm test:unit`):** **12 suites / 36 tests PASSED** en Vitest.
- **Compilación Expo Web (`pnpm export:web`):** **OK (`Exported: dist`)** — 20 rutas estáticas generadas con NativeWind v4 + `react-native-svg` + `@ahorroapp/shared`.
- **Tests de integración (`pnpm test:integration`):** **Pendiente de ejecución local** porque Docker Desktop no estaba iniciado durante las sesiones de build; requiere levantar Postgres (`:5437`) y correr migraciones/push de esquema.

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

## 3. Qué Falta Validar Antes de Dar por Cerrada al 100% la Fase 2

1. **Migraciones Prisma reales:** aún no se ejecutó `prisma migrate dev` (operacional y logs) contra una base PostgreSQL real porque Docker Desktop estaba apagado.
2. **Suite de integración completa contra PostgreSQL (`:5437`):** solo existe [health.test.ts](file:///Users/amartina/proy%20personales/AhorroApp/tests/integration/health.test.ts). Falta correrla y agregar tests de integración que prueben en DB real el flujo completo de Fase 2 (registro, login, rotación/reuso de refresh token, pool `HOURLY_POOL`, presupuesto libre, FCI, workspace compartido `SHARED` y `deleteAccount`).
3. **Prueba funcional end-to-end en navegador y celular:** verificar que los formularios, teclado numérico en iOS/Android, cambio de workspace y flujo completo funcionen sin fricciones al usar la app en vivo.

---

## 4. Con Qué Deberíamos Seguir (Hoja de Acción Priorizada)

### Paso Siguiente Inmediato — Prioridad 1: Validación en Vivo de Fase 2 (Local)
Antes de sumar la Fase 3, conviene confirmar que todo el flujo de Fase 2 funciona contra PostgreSQL real:
1. **Encender Docker Desktop** y copiar `.env.example` a `.env` en la raíz (y `mobile/.env` si se apunta a IP local de la red para probar en celular físico).
2. **Levantar Postgres y correr migraciones iniciales:**
   ```bash
   pnpm db:up
   pnpm prisma:migrate
   pnpm prisma:migrate:logs
   ```
3. **Levantar Postgres de test y correr integración:**
   ```bash
   pnpm test:db:up
   pnpm --filter @ahorroapp/core exec prisma db push --schema=prisma/schema.prisma
   pnpm --filter @ahorroapp/core exec prisma db push --schema=prisma/logs/schema.prisma
   pnpm test:integration
   ```
4. **Sumar suite de integración de negocio de Fase 2** (`tests/integration/phase2-flows.test.ts`) cubriendo Auth, `HOURLY_POOL`, `FreeSpendingBudget`, FCI, `Workspace SHARED` y `DeleteAccount`.
5. **Levantar la app en vivo y hacer smoke test:**
   - Terminal 1: `pnpm dev:back`
   - Terminal 2: `pnpm dev:web` (y `pnpm dev:mobile` con Expo Go en tu teléfono)
   - Probar en vivo: Registro -> Onboarding `20/15/65` -> Crear cuenta FCI `26% TNA` -> Crear fuente `HOURLY_POOL` (133h) -> Liquidar `37.5h` -> Ver Disponible Hoy en tab *Libre* -> Crear `Workspace SHARED` e invitar cuenta de prueba de tu novia -> Probar *Eliminar mi cuenta* con un usuario de prueba.

### Prioridad 2: Despliegue Gratuito Costo \$0 para QA Real en Pareja
Una vez validada en local, dejarla online para que vos y tu novia la usen en el día a día real:
1. Crear 2 bases en **Neon Free Tier** (`ahorroapp` y `ahorroapp_logs`) y aplicar `pnpm prisma:deploy` con `DIRECT_URL`.
2. Desplegar `back/` (Docker) en **Fly.io** o **Render** con las variables productivas (`MASTER_ENCRYPTION_KEY`, `JWT_SECRET`, `CRON_SECRET`).
3. Desplegar `mobile/dist` (generado por `pnpm export:web`) en **Cloudflare Pages** (Web HTTPS con TLS 1.3 post-cuántico).
4. Generar el primer build Android **`.apk` (`eas build -p android --profile preview`)** para instalar directo en el teléfono sin pasar todavía por Play Store.

### Prioridad 3: Fase 3 — Conectores Híbridos y Smart Import
1. Hacer **`/grill-me` técnico de Fase 3** sobre [fase-3-conectores-smart-import.md](file:///Users/amartina/proy%20personales/AhorroApp/docs/fases/fase-3-conectores-smart-import.md) para cerrar:
   - Manejo de restricción de IP en Binance Read-Only desde Fly/Render.
   - Credenciales Sandbox/Producción de PPI API.
   - Formatos reales de CSV/PDF de **Mercado Pago** y **Cocos Capital** + proveedor de OCR/IA para capturas de pantalla.
   - Bucket privado en **Cloudflare R2** y política de borrado inmediato de comprobantes.
2. Implementar Nivel 1 (`BinanceReadOnlyConnector`, `PpiReadOnlyConnector` + Cron HTTP cada 6–12 hs) y Nivel 3 (`SmartImportJob` con revisión humana obligatoria) + tests contractuales con fixtures HTTP reales anonimizados.

### Prioridad 4: Fase 4 — QA Formal y Publicación en Play Store / App Store
1. Definir si las cuentas de tiendas serán **personales independientes** (Google Play USD 25 + Apple Developer USD 99/año) o de **organización**.
2. **Anticipar el cuello de botella de Google Play Personal:** si usás cuenta personal de Google Play, iniciar el track de **Prueba Cerrada con 12 testers durante 14 días continuos** apenas arranque la Fase 4.
3. Preparar cuenta demo `reviewer@ahorroapp.demo`, Política de Privacidad, URL pública de eliminación de cuenta en Cloudflare Pages, TestFlight iOS y envíos EAS (`eas submit`).

### Prioridad 5: Fase 5 — Evolución y Comercialización
1. Agregar Google Sign-In + **Sign in with Apple** (obligatorio en iOS cuando hay login social).
2. Notificaciones push (cobro mensual, alerta de tasa FCI vs dólar, metas alcanzadas) y reportes PDF exportables.
3. Evaluar suscripciones Pro (RevenueCat / IAP) y migración opcional a VPS si supera límites Free Tier.

---

## 5. Prerrequisitos y Cuentas en Manos del Usuario

| Recurso / Cuenta | Costo | Cuándo se necesita |
|---|---|---|
| **Docker Desktop encendido en Mac** | \$0 | **Ya mismo (Prioridad 1)** para migraciones y tests de integración locales |
| **Neon PostgreSQL (Free Tier)** | \$0 | **Prioridad 2** (entorno remoto `dev`/`tst`/`prd`) |
| **Cloudflare (Pages + R2 Free Tier)** | \$0 | **Prioridad 2** (Web) y **Prioridad 3** (Smart Import R2) |
| **Fly.io o Render (Contenedor Docker)** | \$0 – \$5/mes | **Prioridad 2** (hosting público del backend Express) |
| **Expo / EAS Account** | \$0 (Free Tier) | **Prioridad 2 / 4** (`.apk` preview y builds `.aab`/`.ipa`) |
| **Binance & PPI API Keys (Read-Only)** | \$0 | **Prioridad 3** (pruebas reales de Nivel 1) |
| **Google Play Console** | USD 25 (único pago) | **Prioridad 4** |
| **Apple Developer Program** | USD 99 / año | **Prioridad 4** (TestFlight externo + App Store) |
