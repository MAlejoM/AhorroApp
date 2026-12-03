# 04 — Arquitectura del Sistema y Stack Técnico

## 1. Diagrama C4 — Nivel 1: Contexto del Sistema

```mermaid
flowchart TB
    U1["Usuario Inversor / Ingresos Variables"] --> APP["AhorroApp (iOS, Android y Web)"]
    U2["Usuario Pareja / QA (Control sin Friccion)"] --> APP

    APP -->|"HTTPS REST + JWT"| API["AhorroApp Backend API"]

    API -->|"HMAC Read-Only"| BIN["Binance API"]
    API -->|"REST Read-Only"| PPI["PPI API"]
    API -->|"Lectura de Cotizaciones"| FX["Proveedor Cotizacion FX (DolarApi / BCRA)"]
    API -->|"S3 API Privada"| R2["Cloudflare R2 (Archivos Smart Import)"]
    API -->|"Opcional OCR"| AI["Motor OCR / Multimodal"]
    CRON["Scheduler Externo (GitHub Actions / Cloudflare Cron)"] -->|"POST Cron Firmado HMAC"| API
```

---

## 2. Diagrama C4 — Nivel 2: Contenedores (Arquitectura Portable)

```mermaid
flowchart LR
    subgraph Client["Capa Cliente (Unico Codigo Base Expo)"]
        MOB["App Nativa iOS & Android (Expo + SecureStore + Biometria)"]
        WEB["App Web Estatica (React Native Web en Cloudflare Pages)"]
    end

    subgraph Server["Capa Backend Docker (Fly.io / Render / Dokploy)"]
        EXP["Express 4 API + Valibot + Rate Limiter"]
        CORE["Core DDD (Dominio, AppServices, Container DI)"]
        EXP --> CORE
    end

    subgraph Data["Capa Datos y Almacenamiento"]
        PG["PostgreSQL 16 (Neon Free Tier / VPS)"]
        R2B["Cloudflare R2 (Bucket Privado)"]
    end

    MOB -->|"HTTPS JSON"| EXP
    WEB -->|"HTTPS JSON"| EXP
    CORE -->|"Prisma 5"| PG
    CORE -->|"S3 SDK"| R2B
```

---

## 3. Estructura del Monorepo (`pnpm workspace`)

Alineada con los repositorios productivos del equipo (`core/`, `back/`, `tests/`), sumando `shared/` (TypeScript puro para DTOs y esquemas Valibot compartidos con mobile/web) y sustituyendo Next.js por `mobile/` en Expo con `nodeLinker: hoisted` en `pnpm-workspace.yaml` y hooks propios livianos (`useApi`):

```text
AhorroApp/
├── .npmrc                          # Compatibilidad legacy node-linker=hoisted
├── package.json                    # Scripts globales, Husky y lint-staged
├── pnpm-workspace.yaml             # workspaces + nodeLinker: hoisted + allowBuilds (pnpm 12)
├── tsconfig.base.json              # Strict TypeScript compartido
├── AGENTS.md                       # Reglas de arquitectura y código
├── docs/                           # Documentación completa + ADRs + detalle de fases
├── shared/                         # @ahorroapp/shared (DTOs + Valibot sin Node/Prisma)
├── core/
│   ├── prisma/
│   │   ├── schema.prisma           # Esquema operacional (PostgreSQL)
│   │   ├── logs/schema.prisma      # Esquema de logs (PostgreSQL + AsyncBatchTransport)
│   │   └── migrations/
│   └── src/
│       ├── shared-kernel/          # Entity, ValueObject, Money, Dates, Errors
│       ├── modules/
│       │   ├── identity/           # domain/ + application/
│       │   ├── allocation/         # domain/ + application/
│       │   ├── portfolio/          # domain/ + application/
│       │   ├── connectors/         # domain/ + application/
│       │   └── copilot/            # domain/ + application/
│       └── infrastructure/
│           ├── di/container.ts     # Cableado explícito de dependencias
│           ├── security/           # AesGcmSecretCipher, PasswordHasher
│           ├── repositories/       # Implementaciones Prisma
│           ├── connectors/         # BinanceReadOnly, PpiReadOnly
│           ├── parsers/            # CSV / OCR SmartImport
│           └── storage/            # Cloudflare R2
├── back/
│   ├── Dockerfile                  # Imagen productiva multi-stage liviana
│   └── src/
│       ├── config/                 # Validación estricta de env vars al arranque
│       ├── controllers/            # Adaptadores Express + validación Valibot
│       ├── middlewares/            # JWT auth, rate-limit, errorHandler, cronGuard
│       └── http/                   # app.ts, routes.ts, server.ts
├── mobile/
│   ├── app.config.ts               # Configuración Expo iOS / Android / Web
│   ├── eas.json                    # Perfiles EAS Build & Submit
│   └── src/
│       ├── app/                    # Expo Router (tabs, auth, modals)
│       ├── components/             # UI reusable + NativeWind
│       ├── features/               # Pantallas por contexto (Copilot, Income, Portfolio)
│       ├── services/               # Cliente HTTP + refresh token interceptor
│       └── storage/                # SecureStore (nativo) / adapter Web
└── tests/
    ├── unit/                       # Dominio puro, Money, máquinas de estado (Vitest)
    ├── integration/                # Repositorios + HTTP contra Postgres Docker
    └── contracts/                  # Fixtures reales anonimizados de Binance y PPI
```

---

## 4. Arquitectura de Capas en Backend y Core

```mermaid
flowchart TB
    REQ["HTTP Request / Cron Trigger"] --> CTRL["Controller Express + Valibot"]
    CTRL --> APP["Application Service (DTO in/out)"]
    APP --> DOM["Domain Layer (Aggregates, Value Objects, State Machines)"]
    APP --> PORT["Domain Ports (Interfaces)"]
    PORT --> INF["Infrastructure Adapters (Prisma, R2, Binance, PPI, AES-GCM)"]
```

### Regla de Dependencia
- Las flechas de importación apuntan siempre **hacia adentro** (`Controller -> Application -> Domain` e `Infrastructure -> Domain`).
- El paquete `core/src/modules/*/domain/` nunca importa Prisma, Express ni librerías de red. Esto garantiza que toda la lógica financiera (liquidación de horas/USD, regla 20/15/65, interés compuesto FCI y máquinas de estado) sea testeable en milisegundos sin base de datos.

---

## 5. Estrategia de Autenticación y Seguridad en Cliente

| Aspecto | iOS & Android (Nativo) | Web (Expo Static Export) |
|---|---|---|
| **Almacenamiento de Tokens** | `expo-secure-store` (Keychain iOS / Keystore Android) | Memoria de sesión + Cookie `HttpOnly` / almacenamiento seguro sin exponer secrets |
| **Biometría** | `expo-local-authentication` (FaceID / Huella) para desbloqueo rápido de la app | Password / Sesión web estándar |
| **Ciclo de Vida JWT** | Access Token corto (`15 min`) + Refresh Token rotativo (`30 días`) | Access Token corto (`15 min`) + Refresh Token rotativo |
| **Revocación / Baja** | Endpoint `POST /api/auth/logout` y `DELETE /api/account` in-app | Mismo flujo unificado |

---

## 6. Convenciones Transversales

1. **Sin estado de sesión en servidor:** el backend es 100% stateless (JWT firmado + Refresh Tokens en PostgreSQL), permitiendo escalar instancias Docker o dormir/despertar contenedores en Fly.io/Render sin pérdida de sesión.
2. **Idempotencia en Cron y Syncs:** las corridas programadas registran un `SyncJob` por conexión evitando ejecuciones duplicadas si un cron dispara dos veces en paralelo.
3. **Resiliencia en UI:** las pantallas principales cachean el último snapshot patrimonial válido en almacenamiento local para abrir instantáneamente incluso con mala señal celular en la calle.
