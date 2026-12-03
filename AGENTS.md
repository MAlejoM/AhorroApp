# AGENTS.md — Convenciones de Ingeniería y Arquitectura

Este documento establece las reglas obligatorias de arquitectura, código, dominio, seguridad y flujo de trabajo que todo desarrollador o agente de IA debe respetar en **AhorroApp**.

---

## 1. Principios de Arquitectura (Hexagonal + DDD)

El proyecto se estructura como un monorepo `pnpm` inspirado en arquitectura Hexagonal y Domain-Driven Design (DDD):

```text
AhorroApp/
  shared/     # DTOs compartidos, esquemas Valibot y helpers puros multiplataforma (sin Node/Prisma)
  core/       # Dominio puro, Value Objects, AppServices, Container DI, Prisma dual (app + logs) y Winston
  back/       # Adaptadores HTTP Express, middlewares de auth/rate-limit, Cron HTTP
  mobile/     # App Expo (iOS, Android y Web) con Expo Router, NativeWind y hooks propios
  tests/      # Suites Vitest (unit, integration con Postgres Docker) y E2E
  docs/       # Documentación viva del producto, dominio, arquitectura, ADRs, fases y manuales
```

### Reglas estrictas entre capas
1. **Dominio puro (`core/src/modules/<contexto>/domain/`)**:
   - Cero importaciones de `prisma`, `express`, `axios`, `react-native` o SDKs externos.
   - Toda entidad con ciclo de vida hereda de `Entity<T>` (`shared-kernel/Entity.ts`) y valida sus propias transiciones de estado lanzando `DomainError`.
   - Toda comunicación con el exterior (base de datos, brokers, cifrado, parser OCR, reloj, jobs) ocurre exclusivamente a través de **Puertos (interfaces)** definidos en el dominio.
2. **Aplicación (`core/src/modules/<contexto>/application/`)**:
   - Orquesta casos de uso (`<Recurso>AppService.ts`) recibiendo DTOs validados y retornando DTOs planos.
   - No expone entidades de dominio ni modelos de Prisma hacia controladores HTTP o clientes móviles.
3. **Infraestructura (`core/src/infrastructure/` y `back/src/`)**:
   - Implementa los puertos mediante adaptadores concretos (repositorios Prisma, clientes HTTP Binance/PPI, `AesGcmSecretCipher`, `CronHttpTrigger`).
   - La inyección de dependencias se centraliza en un `Container` explícito sin magia oculta de decoradores.
4. **Presentación (`mobile/`)**:
   - Consume únicamente la API REST del backend vía cliente tipado.
   - Jamás almacena secretos de servidor ni realiza cálculos financieros definitivos en el cliente (los simuladores locales solo replican fórmulas para preview rápido; la verdad contable vive en `core/`).

---

## 2. Reglas de Dinero, Tasas y Fechas (Cero Errores Financieros)

### Precisión monetaria (`Money`)
- **Prohibido usar `number` / `float` de JavaScript para almacenar o operar saldos, precios o montos en el dominio o en la base de datos.**
- En base de datos (PostgreSQL / Prisma):
  - Monedas fiduciarias (`ARS`, `USD`): `Decimal(18, 2)` o entero en centavos (`BigInt`).
  - Activos fraccionarios / Crypto (`BTC`, `ETH`, `USDT`, cuotapartes FCI): `Decimal(24, 8)`.
  - Tipos de cambio y tasas (`ExchangeRate`, `TNA`): `Decimal(18, 6)`.
- En dominio (`core/`): operar siempre mediante el Value Object `Money` (respaldado por librería decimal exacta como `decimal.js` o aritmética entera escalada), garantizando igualdad de moneda antes de sumar/restar y redondeo explícito (`ROUND_HALF_EVEN` / `ROUND_HALF_UP` documentado por caso de uso).

### Zona horaria (`Dates.ts`)
- Zona horaria canónica del negocio: **`America/Argentina/Buenos_Aires` (UTC-3 fijo)**.
- Las marcas de tiempo de eventos (`occurredAt`, `createdAt`, `syncedAt`) se almacenan en **UTC** en PostgreSQL (`timestamptz`), y toda lógica de períodos mensuales, cortes diarios de rendimiento FCI y "Presupuesto Libre de hoy/esta semana" se evalúa convirtiendo explícitamente a `America/Argentina/Buenos_Aires` mediante helpers centralizados en `shared-kernel/Dates.ts`.
- Prohibido operar fechas calendario (`@db.Date`) usando getters locales dependientes de la zona del servidor (`getDate()`, `getMonth()`).

---

## 3. Reglas de Seguridad y Conectores Externos

1. **Prohibido el scraping:** No se implementarán bots, headless browsers ni captura de credenciales bancarias/de brokers por usuario/contraseña. Todo conector de Nivel 1 usa API oficial **Read-Only**.
2. **Validación de privilegios al vincular:** Al registrar una API Key de Binance o PPI, el adaptador debe verificar que la clave **no** posea permisos de trading, transferencias ni retiros antes de pasar a estado `Active`. Si posee permisos de escritura, debe rechazarse inmediatamente sin persistir el secreto.
3. **Cifrado en reposo:** Toda API Key / Secret / Token externo se cifra con **AES-256-GCM** (IV aleatorio de 12 bytes + authTag de 16 bytes) antes de guardarse en PostgreSQL.
4. **Cero secretos en logs o respuestas:** Los middlewares de logging y serializadores de error deben redactar cualquier header `Authorization`, `x-api-key`, `apiSecret`, `password` o token JWT.
5. **Tokens en cliente:**
   - iOS / Android: almacenar JWT y Refresh Token exclusivamente en `expo-secure-store` (Keychain / Keystore), nunca en `AsyncStorage`.
   - Web: evitar exponer refresh tokens en almacenamiento accesible si se usa sesión web o aplicar rotación estricta de refresh tokens con expiración corta.
6. **Endpoints de Cron HTTP:** Protegidos mediante firma HMAC-SHA256 + timestamp con ventana anti-replay (máximo 5 minutos) + secreto `CRON_SECRET`.

---

## 4. Calidad de Código, Validación y Testing

- **Validación de entrada:** Todos los endpoints HTTP y casos de uso validan sus entradas con **Valibot** (`safeParse` con mensajes claros de dominio).
- **Código limpio:** Sin comentarios obvios, sin emojis en código ni en logs productivos, funciones cortas con retornos tempranos y sin duplicación de lógica entre adaptadores.
- **Cobertura de tests obligatoria por cambio:**
  - Todo agregado, máquina de estado y cálculo de `Money` / `AllocationEngine` / `YieldProfile` requiere **tests unitarios** en Vitest sin mocks de lógica de negocio.
  - Todo repositorio Prisma y flujo de autenticación/delete-account requiere **tests de integración** contra PostgreSQL real en Docker.
  - Todo conector externo (Binance, PPI) requiere tests contractuales usando **fixtures HTTP grabados** (sin pegar a APIs reales en CI).

---

## 5. Flujo Git y Mantenimiento Documental

1. **Ramas:**
   - `dev`: rama principal de desarrollo e integración continua.
   - `tst`: rama de QA / testing (dispara builds de preview y pruebas).
   - `prd`: rama de producción (protegida; solo recibe cambios vía Pull Request desde `tst`).
2. **Commits:** Seguir **Conventional Commits** en inglés (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
3. **Documentación viva:** Ningún cambio en entidades, transiciones de estado, endpoints o variables de entorno se considera terminado hasta actualizar el documento correspondiente en `docs/` (`02-modelo-de-dominio-ddd.md`, `03-maquinas-de-estado.md`, `07-esquema-de-datos-conceptual.md`, `09-manual-de-usuario-base.md`).
