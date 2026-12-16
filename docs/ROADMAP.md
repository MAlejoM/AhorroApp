# Hoja de Ruta Maestra — AhorroApp (Fases 0 a 5)

> Documento estructurado para seguimiento en **Notion** y control de hitos del proyecto. Cada fase incluye objetivo, épicas con checklists accionables, prerrequisitos externos, riesgos, criterios objetivos de cierre (**Definition of Done**) y temas de investigación previos.

---

## Mapa General de Fases

```mermaid
flowchart LR
    F0["Fase 0: Fundacion Documental y DDD"] --> F1["Fase 1: Scaffolding y CI Base"]
    F1 --> F2["Fase 2: MVP Core (Pagate Primero)"]
    F2 --> F25["Fase 2.5: Hardening, DDD Estricto y Balance Real"]
    F25 --> F3["Fase 3: Conectores Hibridos y Smart Import"]
    F3 --> F4["Fase 4: QA en Pareja y Tiendas (Play/App Store)"]
    F4 --> F5["Fase 5: Evolucion y Comercializacion"]
```

---

## Resumen Ejecutivo por Fase

| Fase | Nombre | Objetivo Principal | Duración Estimada | Hito / Entregable Visible |
|---|---|---|---|---|
| **Fase 0** | Fundación Documental | Cerrar visión, DDD, máquinas de estado, arquitectura, seguridad, compliance y plan | **Completada** (`d65930f`) | Repo Git privado + documentación fundacional completa |
| **Fase 1** | Scaffolding e Infra Base | Levantar monorepo `pnpm` (`shared`, `core`, `back`, `mobile`, `tests`) + Postgres + CI | **Implementada (pendiente `logs/schema.prisma` + migraciones)** | Monorepo base; falta restaurar `logs/schema.prisma` excluido por `.gitignore` |
| **Fase 2** | MVP Core | Motor "Pagate a vos mismo primero", FCI automático, Presupuesto Libre y pareja | **Base implementada (`75b9772`, brechas -> Fase 2.5)** | Flujos base en código; auditoría detectó brechas críticas a cerrar en Fase 2.5 |
| **Fase 2.5** | Hardening, DDD Estricto y Balance Real | Cerrar seguridad (Resend, cookie Web, RBAC), DDD/repositorios 100%, valuación FX/cripto y UI sin hardcodes | **Implementada (pendiente correr migraciones e integración con Docker)** | MVP auditado, endurecido y editable en Web/Móvil; falta correr Postgres `:5437` con Docker encendido |
| **Fase 3** | Conectores Híbridos | Binance Read-Only, PPI Read-Only, Cron HTTP y Smart Import (captura/PDF/CSV) | **En pausa (tras relevar APIs)** | Patrimonio consolidado automático en ARS y USD sin carga manual tediosa |
| **Fase 4** | QA y Publicación Tiendas | Pruebas reales en pareja, compliance Apple/Google y release en Stores | 3–4 semanas (incluye 14 días Play Store) | App aprobada y publicada en **Play Store**, **App Store** y **Web** |
| **Fase 5** | Evolución y Venta | OAuth nativo (Apple/Google), alertas avanzadas y monetización opcional | Continua | Producto maduro listo para escalar o comercializar/vender |

---

## Fase 0 — Fundación Documental y Diseño (Completada)

- **Objetivo:** Definir reglas de negocio, arquitectura Hexagonal/DDD, máquinas de estado, esquema conceptual de datos, análisis de infraestructura portable y compliance de tiendas antes de escribir código.
- **Estado:** Completada.
- **Entregables:** `README.md`, `AGENTS.md`, `docs/ROADMAP.md`, `docs/01` a `docs/09` y `docs/adr/ADR-001` a `ADR-003`.

---

## Fase 1 — Scaffolding, Monorepo e Infraestructura Base

### Objetivo y Valor Entregado
Dejar la columna vertebral técnica funcionando de extremo a extremo (Empty Walking Skeleton): un monorepo `pnpm` limpio con `core/` (DDD + Prisma), `back/` (Express + Valibot), `mobile/` (Expo iOS/Android/Web), Postgres local en Docker para desarrollo/tests, y despliegue continuo base hacia entorno de prueba.

### Épicas y Checklist Operativo (Notion)

#### 1.1. Monorepo y Workspace `pnpm`
- [x] Configurar `package.json` raíz, `pnpm-workspace.yaml` (`shared`, `core`, `back`, `mobile`, `tests`) y `tsconfig.base.json` estricto.
- [x] Configurar Husky (`pre-commit` con `typecheck`; `pre-push` protegiendo rama `prd`).
- [x] Crear `shared-kernel` en `core/`: `Entity.ts`, `ValueObject.ts`, `Money.ts` (con `decimal.js`), `Dates.ts` (`America/Argentina/Buenos_Aires`), `DomainError.ts`, `ApiError.ts`.

#### 1.2. Persistencia y Backend Base
- [x] Configurar Prisma 5 en `core/` (esquema dual operacional + logs) con modelos base `User`, `Workspace`, `WorkspaceMembership` y `RefreshToken`.
- [ ] Restaurar `core/prisma/logs/schema.prisma` (excluido por `logs/` en `.gitignore`) y generar migraciones iniciales contra Docker/Neon encendido *(ver Fase 2.5)*.
- [x] Definir `docker-compose.yml` local (PostgreSQL 16 `:5436`) y `docker-compose.test.yml` (Postgres `tmpfs` `:5437`).
- [x] Configurar `back/` con Express 4, `helmet`, `cors`, `rate-limiter`, `requestLogger` (con redacción de secretos) y endpoint `GET /api/health`.
- [x] Implementar `AesGcmSecretCipher` (`ISecretCipher`) y `CronHttpGuard` (verificación HMAC-SHA256 + anti-replay) con tests unitarios.

#### 1.3. App Multiplataforma Expo (iOS, Android, Web)
- [x] Inicializar `mobile/` con Expo SDK 52, **Expo Router** (rutas tipadas), **NativeWind v4** y soporte **React Native Web**.
- [x] Configurar `app.config.ts` con Bundle Identifier (`app.ahorro.mobile{.dev,.tst}`) y Package Name definitivos + `eas.json`.
- [x] Implementar `apiClient` con manejo de `accessToken` + `refreshToken` usando `expo-secure-store` en nativo y memoria en Web.
- [x] Validar compilación estática Web (`pnpm export:web`) con resultado exitoso.
- [ ] Validar arranque en simulador iOS / emulador Android / Expo Go conectado al backend real.

#### 1.4. CI y Entorno Cloud Inicial
- [x] Crear workflow de GitHub Actions (`.github/workflows/ci.yml`): `pnpm install`, `pnpm typecheck`, `pnpm test:unit`, `pnpm test:integration`, `pnpm export:web`.
- [x] Documentar `.env.example` completo en raíz.
- [ ] Configurar las 2 bases de datos en **Neon Free Tier** (`ahorroapp` y `ahorroapp_logs`).

### Prerrequisitos Externos (Usuario)
- Cuenta creada en **Neon** (Free Tier) con cadena de conexión `DATABASE_URL` (pooled y direct para migraciones).
- Cuenta en **Expo (expo.dev)** vinculada al repositorio o CLI local.

### Riesgos y Mitigaciones
- *Incompatibilidad de versiones entre Expo SDK, React Native Web y NativeWind:* fijar versiones exactas recomendadas por `npx expo install` y validar `expo export --platform web` desde el día 1.
- *Errores de precisión con `Money` o fechas UTC:* cubrir `Money.ts` y `Dates.ts` con al menos 20 tests unitarios antes de construir lógica de negocio.

### Definition of Done (Fase 1)
- `pnpm typecheck` y `pnpm test` pasan en verde en local y en GitHub Actions.
- `mobile/` abre en Web y en dispositivo/simulador mostrando el estado del backend (`GET /api/health` -> `200 OK` contra PostgreSQL real).

### Documentación de Investigación Previa a Fase 1
- Investigar compatibilidad exacta del SDK actual de **Expo** con `react-native-web`, `NativeWind v4` y `pnpm` (configuración `node-linker=hoisted` o `metro.config.js` para monorepos).

---

## Fase 2 — MVP Core ("Pagate a vos mismo primero")

### Objetivo y Valor Entregado
Entregar la primera versión realmente utilizable en el día a día por vos y por tu novia como QA: registrar ingresos (fijos o variables por hora/USD/retenciones), ejecutar el plan de asignación por etapas, simular el crecimiento en FCI/USD, gestionar cuentas manuales con rendimiento automático y visualizar el **Presupuesto Libre Sin Culpa**.

### Épicas y Checklist Operativo (Notion)

#### 2.1. Autenticación, Workspaces y Compliance de Cuenta
- [x] Registro e inicio de sesión con Email + Password (`scrypt` post-cuántico en `node:crypto`), JWT `HS512` (15m) + Refresh Token rotativo (30d). *(Endurecimiento atómico, cookie Web `HttpOnly` y Resend en Fase 2.5)*
- [x] Desbloqueo biométrico local (`expo-local-authentication` FaceID / Huella) + toggle `PATCH /api/auth/biometrics`.
- [x] Gestión de **Workspaces**: creación automática de `Workspace PERSONAL` al registrarse + flujo de invitación y aceptación para `Workspace SHARED` (pareja). *(RBAC `OWNER`/`MEMBER` y tokens 128-bit en Fase 2.5)*
- [ ] Flujo seguro de **Eliminación de Cuenta In-App** (`POST /api/account/delete`): hoy el borrado en cascada elimina su propio registro `AccountDeletionRequest` y cuentas/aportes compartidos *(corregido en Fase 2.5)*.

#### 2.2. Motor de Ingresos y Asignación ("Pagate Primero")
- [x] Configuración de `IncomeSource` (`FIXED` y `HOURLY_POOL` con grilla USD/h, % comisión y % retención/reinversión empresarial). *(Des-hardcodear UI en Fase 2.5)*
- [x] Registro de `IncomeEvent`: cálculo determinístico de neto en mano, contador acumulado de reinversión empresa y disparo de asignación. *(Corregir fechas UTC-3 `YYYY-MM-DD` en Fase 2.5)*
- [x] Motor de `AllocationRule` por **etapas (`SavingsPlanStage`)** (ej. 20/15/65 y transiciones Colchón -> Diversificación -> Crecimiento). *(Confirmación por usuario sin mutar en `GET /copilot` en Fase 2.5)*
- [x] **Presupuesto Libre Sin Culpa (`FreeSpendingBudget`)**: cálculo de disponible del mes, semana y hoy + modo dual (gasto rápido 2 toques o ajuste semanal de saldo).

#### 2.3. Cuentas, Rendimiento FCI Automático y Tipo de Cambio
- [ ] CRUD completo de `FinancialAccount` (crear, editar, archivar, movimientos/transferencias, todas las monedas e instituciones) con soporte `PRIVATE_TO_OWNER` o `WORKSPACE_SHARED`. *(Hoy solo creación parcial en ARS Mercado Pago; completar en Fase 2.5)*
- [x] `YieldProfile`: TNA configurable, capitalización diaria automática en `America/Argentina/Buenos_Aires` y botón de **"Conciliar saldo real"**. *(Habilitar TNA en `USDT` en Fase 2.5)*
- [x] Módulo `FxRate`: adaptador `DolarApiProvider` (**Oficial, MEP, CCL, Crypto**) con caché PostgreSQL + override manual por evento. *(Corregir caché/escrituras y valuación `BTC`/`ETH` en Fase 2.5)*

#### 2.4. Copiloto, Simulador, Onboarding y Validación Real
- [x] Pantalla **Simulador Interactivo de Cartera** con gráfico SVG (`react-native-svg`) a 3, 6, 12 y 24 meses.
- [ ] Alertas tempranas en dashboard: *Cobertura cambiaria* y *Progreso hacia meta de colchón* *(reparar lógica muerta y cálculo FX 30d en Fase 2.5)*.
- [x] Onboarding guiado diferenciado (*Inversor 20/15/65* vs *Orden Simple 50/30/20*). *(Agregar edición posterior de `SavingsPlan` en Fase 2.5)*
- [ ] Correr migración Prisma real y suite de integración de Fase 2 contra PostgreSQL (`:5437` / Neon).
- [ ] Validación real en pareja (vos y tu novia usando la app durante al menos 1 ciclo de cobro real).

### Prerrequisitos Externos (Usuario)
- Definir montos reales iniciales para probar escenarios en pareja.
- Proveer fuente preferida de cotización dólar (ej. API pública DolarApi / ArgentinaDatos o carga manual asistida).

### Riesgos y Mitigaciones
- *Fricción para usuarios que no quieren cargar cada gasto:* hacer que el registro de gastos sea opcional sobre el **Presupuesto Libre** (permitiendo ajustar saldo restante semanalmente en vez de cargar ítem por ítem).
- *Desfasaje de rendimiento FCI por fines de semana o feriados:* usar cálculo diario configurable con conciliación rápida contra el saldo real que muestra la billetera.

### Definition of Done (Fase 2)
- Tests unitarios completos de `AllocationEngine`, `SavingsPlanStage`, `YieldProfile` y `FreeSpendingBudget`.
- Tests de integración contra Postgres real para registro, workspaces compartidos, asignación de ingreso y borrado de cuenta.
- Vos y tu novia usando la app en entorno de preview (Expo Go / Web) durante al menos 1 ciclo de cobro real y validando cálculos.

### Documentación de Investigación Previa a Fase 2
- Investigar fuentes públicas confiables y gratuitas de cotización ARS/USD en Argentina (ej. `dolarapi.com` / BCRA) y su tolerancia a fallos/caché en DB.
- Diseñar prototipos de UX de las 4 pantallas clave (Dashboard Copiloto, Registro de Ingreso/Asignación, Presupuesto Libre diario y Simulador) optimizados para uso con una mano.

---

## Fase 2.5 — Hardening de Seguridad, Refactor Hexagonal/DDD Estricto y Balance Real Editable

> Especificación técnica completa en [fase-2.5-hardening-mvp.md](./fases/fase-2.5-hardening-mvp.md).

### Objetivo y Valor Entregado
Cerrar todos los hallazgos críticos y altos de la auditoría (2026-12-16) antes de desplegar en línea: dejar la base compilando con migraciones reales, blindar autenticación/cookies/Resend y privacidad `SHARED`, completar el refactor **Hexagonal + DDD estricto** (entidades + repositorios), corregir el cálculo FX/cripto/alertas y dejar la app móvil/web 100% editable para gestionar un balance real consolidado.

### Épicas y Checklist Operativo (Notion)

#### 2.5.1. Infraestructura, Prisma Dual, Neon y CI
- [x] Corregir `.gitignore` (`logs/` -> `/logs/`), restaurar `core/prisma/logs/schema.prisma` y validar `prisma:generate`. *(Pendiente correr `prisma migrate dev` con Docker encendido)*
- [x] Reparar caché de `DolarApiProvider` (frescura por `fetchedAt` local, deduplicación/upsert, cooldown en `?refresh=true`, flag `isStale`) y separar `/api/health/live` vs `/api/health/ready` sin despertar Neon `logsDb` si `LOG_TO_DB=false`.
- [x] Endurecer índices/precisiones en `schema.prisma` (`Decimal(18,6)` en TNA, `Decimal(24,8)` en `anchorBalance`), `env.ts` productivo, `back/Dockerfile`, `docker-compose.yml` (`127.0.0.1`) y `.github/workflows/ci.yml`.

#### 2.5.2. Seguridad, Auth, Resend, Cookies Web y Criptografía
- [x] Integrar **Resend** vía puerto `IEmailSender`: verificación de email al registrarse, "Olvidé mi contraseña", cambio de contraseña autenticado e invitaciones `SHARED` (tokens 128-bit SHA-256).
- [x] Revisar patrón de **Kinesia Center** e implementar cookie `HttpOnly; Secure; SameSite` para Refresh Token en Web (access token en memoria; `expo-secure-store` en nativo) + rotación atómica en `$transaction` sin falsos positivos post-logout.
- [x] Separar `ForbiddenError` (`403`) de `UnauthorizedError` (`401`), añadir `maxLength` en passwords, rate limiters dedicados (`IP + email`), subir `scrypt` (`N >= 32768`, `maxmem` explícito) + anti-timing oracle, RBAC `OWNER`/`MEMBER` en `SHARED` y `deleteAccount` seguro (anonimizando `AccountDeletionRequest`/`GoalContribution` y transfiriendo `WORKSPACE_SHARED`).
- [x] Validar UUIDs/rangos en Valibot + mapeo completo en `errorHandler.ts` (`P2023`/`P2025`/`P2003`/`SyntaxError`), y endurecer `AesGcmSecretCipher` (keyring `keyVersion` + AAD), `CronHttpGuard` (store anti-replay) y `redact.ts` (`Symbol`s Winston + profundidad ilimitada).

#### 2.5.3. Refactor Hexagonal/DDD Estricto y Correcciones Financieras
- [x] Completar `Entity<T>` para todos los agregados con ciclo de vida, Value Objects (`Percentage`, `ExchangeRate`, `DateAR`, `EncryptedSecret`), interfaces de repositorios y adaptadores Prisma en `core/src/infrastructure/repositories/` (sin `AppPrismaClient` en AppServices ni `prisma` exportado en `core/index.ts`).
- [x] Implementar CRUD completo de cuentas + historial de ajustes/transferencias para balance real editable, FX canónico configurable por workspace (default `MEP`, `CRYPTO` para `USDT` con TNA, precio cacheado `ICryptoPriceProvider` para `BTC`/`ETH`).
- [x] Convertir `GET /copilot` en lectura pura (aislando `PRIVATE_TO_OWNER` en `SHARED`), reparar las 3 `CoverageAlert` con variación FX 30d real, confirmación explícita de cambio de etapa (`POST /savings-plan/stage`), reset mensual a `0` en `FreeSpendingBudget` y fechas `YYYY-MM-DD` en UTC-3.

#### 2.5.4. Mobile / Web: Balance Real Editable y Seguridad Cliente
- [x] Des-hardcodear `cuentas.tsx`, `ingresos.tsx`, `libre.tsx`, `simulador.tsx` y `perfil.tsx` (editor `FIXED`/`HOURLY_POOL`, FX en vivo, edición de `SavingsPlan`, aportes a metas, `WorkspaceBar` global, estados loading/error y biometría en `AppState`).
- [x] Conectar fallo de refresh en `apiClient` con `AuthContext`, añadir `AbortController` timeout, `RootErrorBoundary` y configurar `EXPO_PUBLIC_API_URL` HTTPS en `eas.json` / `app.config.ts`.

#### 2.5.5. Suite de Tests Completa y Documentación Viva
- [x] Cubrir entidades DDD, casos borde financieros y seguridad con unit tests (`tests/unit/`) y crear suite de integración real `tests/integration/phase2-flows.test.ts`.
- [ ] Ejecutar migraciones Prisma y `pnpm test:integration` contra PostgreSQL (`:5437`) al encender Docker Desktop.
- [x] Actualizar `docs/02`, `03`, `06`, `07` y `09` al cerrar los cambios (`AGENTS.md §5`).

### Definition of Done (Fase 2.5)
- `pnpm build`, `pnpm typecheck`, `pnpm test:unit` y `pnpm test:integration` (contra Postgres `:5437` con migraciones reales) en verde local y en CI.
- Flujos completos de Auth + Resend + Cookie `HttpOnly` Web + RBAC `SHARED` + balance real editable funcionando en Expo Web y dispositivo móvil sin datos hardcodeados.

---

## Fase 3 — Conectores Híbridos (Binance, PPI) y Smart Import *(En Pausa)*

> **Estado:** En pausa hasta cerrar Fase 2.5 e investigar qué APIs reales se encuentran disponibles para integrar.

### Objetivo y Valor Entregado
Eliminar la carga manual repetitiva en brokers y billeteras mediante la arquitectura híbrida de 3 niveles: sincronización automática Read-Only con **Binance** y **PPI**, Cron HTTP amigable con Neon Free Tier y flujo de **Smart Import** (captura de pantalla, PDF o CSV) para **Mercado Pago, Cocos Capital y bancos**.

### Épicas y Checklist Operativo (Notion)

#### 3.1. Puerto de Conectores y Seguridad Criptográfica
- [ ] Implementar máquina de estados completa de `ConnectorConnection` (`PendingValidation` -> `Active` -> `Syncing` -> `Degraded` / `InvalidCredentials` -> `Disconnected`).
- [ ] Almacenamiento cifrado de API Key / Secret con AES-256-GCM y enmascaramiento en UI (`****7f3a`).
- [ ] Validación estricta de permisos **Read-Only** en el handshake inicial.

#### 3.2. Nivel 1 — Conectores Oficiales Read-Only
- [ ] **Adaptador Binance (`BinanceReadOnlyConnector`):** lectura de saldos Spot / Earn (`Simple Earn`) mediante firma HMAC-SHA256, conversión a `AssetHolding` y test contractual con fixtures reales anonimizados.
- [ ] **Adaptador PPI (`PpiReadOnlyConnector`):** autenticación oficial API de Portfolio Personal Inversiones, lectura de tenencias (CEDEARs, Bonos, ONs, FCI, Liquidez ARS/USD) y normalización a `AssetHolding`.
- [ ] **Cron HTTP de Sincronización:** endpoint `POST /api/internal/cron/sync-connectors` ejecutado cada 6–12 horas desde GitHub Actions o Cloudflare Cron (despierta Neon solo segundos por corrida) + botón de sync manual con cooldown anti-abuso (ej. 1 vez cada 5 min).

#### 3.3. Nivel 3 — Smart Import (Mercado Pago, Cocos, Bancos)
- [ ] Upload seguro de imagen/PDF/CSV mediante URL prefirmada o streaming controlado hacia **Cloudflare R2** (con TTL de expiración automática si se opta por borrado tras procesar).
- [ ] Pipeline de extracción `IImportParser`:
  - **CSV / Excel estructurado:** parsers determinísticos para extractos de Mercado Pago, Cocos y bancos locales.
  - **Captura / PDF:** extracción de texto/OCR (ej. Gemini API multimodal o motor OCR desacoplado detrás de interfaz) devolviendo propuesta estructurada (`saldo`, `moneda`, `rendimiento`, `fecha`, `confianza`).
- [ ] Pantalla de **Revisión y Confirmación Humana (`SmartImportReview`)**: el usuario revisa/edita los montos detectados antes de pasar a estado `Confirmed` e impactar en `FinancialAccount`.

### Prerrequisitos Externos (Usuario)
- Cuenta **Cloudflare R2** (Free Tier, 10 GB) para almacenamiento privado temporal de importaciones.
- API Key **Read-Only** propia en **Binance** y credenciales API habilitadas en **PPI** para pruebas reales.
- API Key de modelo multimodal (ej. **Gemini API**) si se habilita extracción por captura/PDF.

### Riesgos y Mitigaciones
- *Cambios en endpoints o rate limits de Binance / PPI:* aislar cada conector en su adaptador con circuit breaker simple y transición a estado `Degraded` sin afectar el resto de la app.
- *Alucinaciones en OCR de capturas:* **nunca** impactar un saldo automáticamente desde una captura/PDF sin pantalla explícita de confirmación humana (`PendingReview` -> `Confirmed`).

### Definition of Done (Fase 3)
- Sincronización exitosa de al menos 1 cuenta Binance Read-Only y 1 cuenta PPI Read-Only en entorno real.
- Flujo Smart Import completado de punta a punta con una captura/resumen de Mercado Pago y uno de Cocos Capital.
- Suite de tests contractuales (fixtures) y tests de encriptación/permisos pasando en CI.

### Documentación de Investigación Previa a Fase 3
- Revisar documentación oficial vigente de **Binance Spot/Earn API** (restricciones de IP vs sin restricción de IP, `permissions` endpoint) y **PPI REST API** (entorno Sandbox y Producción, límites de requests).
- Evaluar formato real de extractos CSV/PDF de Mercado Pago y Cocos Capital para diseñar parsers determinísticos antes de recurrir a OCR/IA.

---

## Fase 4 — QA en Pareja, Compliance y Publicación en Tiendas (PoC Mobile)

### Objetivo y Valor Entregado
Cumplir el objetivo de validación empresarial/personal publicando **AhorroApp** en **Google Play Store**, **Apple App Store** y **Web**, superando las validaciones reales de ambas tiendas con un producto estable validado en uso real.

### Épicas y Checklist Operativo (Notion)

#### 4.1. QA Funcional y Estabilidad
- [ ] Plan de pruebas con primera usuaria QA (pareja) durante 2–3 semanas cubriendo: onboarding, gastos diarios, espacio compartido, sincronización y borrado/recuperación de sesión.
- [ ] Telemetría básica respetuosa de privacidad (error tracking de crashes en Expo/Sentry o logs estructurados en backend, sin datos financieros sensibles).
- [ ] Hardening de seguridad: auditoría de headers, rate limits, validación de JWT expirados y pruebas de flujo offline/red lenta en mobile.

#### 4.2. Preparación de Activos y Compliance Legal
- [ ] Redactar **Política de Privacidad** y **Términos de Uso** públicos (hosteados en Cloudflare Pages bajo la web de AhorroApp) + URL pública de solicitud de eliminación de cuenta (exigida por Google Play).
- [ ] Implementar **Disclaimer Financiero** visible: AhorroApp es una herramienta informativa de gestión personal y no brinda asesoramiento financiero regulado (CNV/SEC).
- [ ] Crear **Cuenta Demo de Revisión** (usuario/clave precargados con datos ficticios y conectores simulados) para que los revisores de Apple y Google prueben todas las pantallas sin tener cuenta en Binance/PPI.
- [ ] Diseñar iconos adaptativos, splash screen y capturas oficiales (iPhone 6.7", iPad si aplica, Android Phone).

#### 4.3. Compilación y Publicación (EAS + Tiendas)
- [ ] Configurar `eas.json` con perfiles `development`, `preview` y `production`.
- [ ] **Web:** desplegar build estático en **Cloudflare Pages** con HTTPS automático.
- [ ] **Android (Google Play Console):**
  - Configurar cuenta de Google Play Developer (USD 25 único pago).
  - Completar formulario *Data Safety*, clasificación de contenido y declaración de app financiera.
  - Si es cuenta personal nueva: ejecutar **Prueba Cerrada con 12 testers durante 14 días continuos** (requisito actual de Google Play) antes de solicitar acceso a Producción.
- [ ] **iOS (Apple App Store Connect):**
  - Configurar cuenta Apple Developer (USD 99/año), certificados y perfiles vía EAS.
  - Completar *App Privacy*, textos de permisos (`NSFaceIDUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`).
  - Publicar en **TestFlight** (beta interna y externa) y enviar a **App Review**.

### Prerrequisitos Externos (Usuario)
- Inscripción activa en **Google Play Console** (USD 25) y **Apple Developer Program** (USD 99/año), definiendo si se publican bajo cuenta personal o cuenta corporativa de prueba.
- Reclutar 12 personas de confianza (equipo, amigos, familia) para los 14 días de prueba cerrada en Android si se usa cuenta personal de Google Play.

### Riesgos y Mitigaciones
- *Rechazo de Apple por Guideline 3.1.1 / 5.1.1 / 2.1:* asegurar cuenta demo funcional, botón visible de "Eliminar mi cuenta" in-app y ausencia de links externos que parezcan evadir pagos si no hay suscripción aún.
- *Demora de 14 días en Google Play Personal:* iniciar el track de Closed Testing apenas arranque la Fase 4 mientras se terminan los ajustes de iOS/Web.

### Definition of Done (Fase 4)
- App aprobada y descargable en **Google Play Store** (Producción o Open Testing verificado), **Apple App Store** (TestFlight aprobado + Producción) y **Web** en HTTPS.
- Documentación de aprendizajes de publicación (`docs/08-compliance-play-store-app-store.md` actualizada con los hallazgos reales de la review) lista para replicar en proyectos de Geiko.

### Documentación de Investigación Previa a Fase 4
- Verificar políticas vigentes de **Google Play** sobre apps de finanzas personales y verificación de identidad D-U-N-S (si se publica como organización).
- Verificar últimas exigencias de **Apple App Review** respecto a SDKs de privacidad (`PrivacyInfo.xcprivacy`) en Expo SDK vigente.

---

## Fase 5 — Evolución, Inteligencia y Preparación para Comercialización

### Objetivo y Valor Entregado
Transformar la PoC validada en un producto maduro listo para escalar a cientos/miles de usuarios o para ser transferido/vendido con valor comercial comprobado.

### Épicas y Checklist Operativo (Notion)
- [ ] **Auth Social Nativo:** agregar Google Sign-In + **Sign in with Apple** obligatorio en iOS si hay OAuth de terceros.
- [ ] **Conectores Adicionales:** evaluar APIs nuevas disponibles (ej. Balanz, IOL InvertirOnline, Lemon/Belo si habilitan OAuth/Read-Only oficial) y mejorar precisión de Smart Import.
- [ ] **Copiloto Inteligente:** notificaciones push (`expo-notifications`) de cobro/asignación, alertas automáticas cuando el rendimiento del FCI pierde contra el dólar MEP/Oficial, y resumen mensual exportable en PDF.
- [ ] **Infraestructura Escala & Monetización:**
  - Evaluar migración a Postgres dedicado / Dokploy o plan pago de Neon si se superan límites free tier.
  - Implementar modelo **Freemium / Suscripción** (RevenueCat + In-App Purchases obligatorios para contenido digital en iOS/Android) si se comercializa al público.
- [ ] **Handover Pack (Data Room para Venta/Transferencia):** empaquetar manuales, runbooks de deploy, transferencia de repositorios/cuentas y métricas de retención/uso.

### Definition of Done (Fase 5)
- Producto operando con usuarios activos recurrentes, métricas de retención medidas, pipeline automatizado de releases mobile/web y paquete documental completo para escalar o transferir la propiedad intelectual.
