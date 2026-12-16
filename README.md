# AhorroApp — Copiloto de Ahorro e Inversión

**AhorroApp** es un copiloto financiero bimonetario (ARS / USD) diseñado bajo el principio **"Pagate a vos mismo primero"**. A diferencia de las aplicaciones tradicionales de control de gastos que registran el pasado, AhorroApp automatiza el destino de cada ingreso apenas entra, gestiona reglas dinámicas por etapas (colchón de liquidez hacia diversificación en moneda dura), proyecta interés compuesto y calcula un **Presupuesto Libre Sin Culpa** para el gasto diario.

Adicionalmente, el proyecto funciona como **Prueba de Concepto (PoC) de ingeniería móvil multiplataforma** (iOS, Android y Web desde un único código base) siguiendo estándares de arquitectura Hexagonal + Domain-Driven Design (DDD), seguridad criptográfica y cumplimiento de **Google Play Store** y **Apple App Store**.

---

## Estado Actual del Proyecto

- **Fase actual:** **Fase 2.5 (Hardening, Refactor Hexagonal/DDD Estricto, Balance Real Editable y Docs Vivas)** implementada en código en `dev` (pendiente encender Docker Desktop para correr `prisma migrate dev` y `pnpm test:integration` en `:5437`). **Fase 3** queda en pausa hasta relevar APIs disponibles.
- **Próximo paso inmediato:** Encender Docker Desktop, correr migraciones iniciales + `pnpm test:integration` (`health.test.ts` + `phase2-flows.test.ts`), y pasar al deploy gratuito de prueba (Neon + Fly.io + Cloudflare Pages). Ver detalle completo en [Fase 2.5](./docs/fases/fase-2.5-hardening-mvp.md) y [Estado Actual, Avances y Próximos Pasos](./docs/ESTADO-Y-AVANCES.md).
- **Rama principal de trabajo:** `dev` (`MAlejoM/AhorroApp`, privado personal).

---

## Stack Tecnológico Objetivo

| Capa | Tecnología | Propósito |
|---|---|---|
| **Monorepo** | `pnpm` workspaces | Orquestación de paquetes (`shared`, `core`, `back`, `mobile`, `tests`) |
| **Core & Dominio** | TypeScript + DDD puro + Prisma 5 + Valibot | Entidades, Value Objects (`Money`), casos de uso y esquemas |
| **Backend API** | Node.js 20+ + Express 4 + JWT + AES-256-GCM | API REST, autenticación, cifrado de credenciales y Cron HTTP |
| **App Multiplataforma** | React Native + Expo (Expo Router + NativeWind + RN Web) | Binario nativo iOS/Android + exportación estática Web |
| **Base de Datos** | PostgreSQL 16 (Neon Free Tier en arranque / portable a VPS) | Persistencia operacional y de auditoría |
| **Storage** | Cloudflare R2 (S3-compatible) | Respaldo privado temporal para archivos de Smart Import |
| **Distribución Mobile** | EAS Build & EAS Submit | Compilación en la nube y entrega a TestFlight / Play Console |

---

## Índice Maestro de Documentación

Toda la documentación está redactada en Markdown estándar compatible con GitHub y **Notion**:

### Estrategia y Planificación
- [Estado Actual, Avances y Próximos Pasos](./docs/ESTADO-Y-AVANCES.md) — Resumen detallado al día de hoy, auditorías resueltas, brechas y plan priorizado.
- [Hoja de Ruta Detallada (Fases 0 a 5)](./docs/ROADMAP.md) — Épicas, checklists accionables, riesgos y Definition of Done para Notion.
- [Fase 1 — Especificación Técnica de Scaffolding](./docs/fases/fase-1-scaffolding.md) — Arquitectura exacta del monorepo, `shared/`, Postgres dual en Neon, seguridad y Expo/Metro.
- [Fase 2 — Especificación Técnica del MVP Core](./docs/fases/fase-2-mvp-core.md) — Auth con `scrypt` post-cuántico, pareja (`SHARED`), motor `HOURLY_POOL`, FCI diario, Presupuesto Libre y Simulador SVG.
- [Fase 2.5 — Hardening, Refactor Hexagonal/DDD y Balance Real](./docs/fases/fase-2.5-hardening-mvp.md) — Cierre de auditoría (2026-12-16) y decisiones `/grill-me`: seguridad (Resend, cookies Web, RBAC), DDD estricto y balance real editable.
- [Fase 3 — Conectores Híbridos y Smart Import (Resumen)](./docs/fases/fase-3-conectores-smart-import.md) — *(En pausa hasta relevar APIs)* Binance/PPI Read-Only, Cron HTTP y Smart Import (captura/PDF/CSV).
- [Fase 4 — QA en Pareja y Tiendas (Resumen)](./docs/fases/fase-4-qa-y-tiendas.md) — Compliance Google Play / App Store, TestFlight y builds EAS.
- [Fase 5 — Evolución y Comercialización (Resumen)](./docs/fases/fase-5-evolucion-y-venta.md) — OAuth nativo, alertas push, monetización IAP y Handover Pack.
- [01 — Visión, Producto y Diferenciador](./docs/01-vision-y-producto.md) — Propuesta de valor, matriz competitiva, arquetipos de usuario y KPIs.
- [AGENTS.md](./AGENTS.md) — Reglas de ingeniería, convenciones DDD, precisión monetaria, fechas y flujo Git.

### Diseño de Dominio y Arquitectura
- [02 — Modelo de Dominio (DDD)](./docs/02-modelo-de-dominio-ddd.md) — Lenguaje ubicuo, Bounded Contexts, Agregados, Value Objects, Puertos y Eventos.
- [03 — Máquinas de Estado](./docs/03-maquinas-de-estado.md) — Diagramas de transición y reglas de invariancia para 6 ciclos críticos.
- [04 — Arquitectura y Stack Técnico](./docs/04-arquitectura-y-stack.md) — Diagramas C4, capas hexagonales, flujo de sesión Mobile/Web y estructura del monorepo.
- [07 — Esquema Conceptual de Datos](./docs/07-esquema-de-datos-conceptual.md) — Diagrama Entidad-Relación (`erDiagram`), precisión decimal y estrategia de migración.

### Infraestructura, Conectores y Tiendas
- [05 — Infraestructura Portable y Costos](./docs/05-infraestructura-y-costos.md) — Topología costo 0 en Neon + Cloudflare + Fly/Render vs Dokploy VPS, y proyección por escala.
- [06 — Conectores Híbridos y Seguridad](./docs/06-conectores-y-seguridad.md) — Arquitectura en 3 niveles (Binance/PPI Read-Only, FCI TNA, Smart Import), AES-256-GCM y modelo de amenazas.
- [08 — Compliance Play Store y App Store](./docs/08-compliance-play-store-app-store.md) — Checklist operativo para aprobación en Google Play y Apple Review.
- [09 — Manual de Usuario Base](./docs/09-manual-de-usuario-base.md) — Guía viva de uso, creación de API Keys Read-Only y gestión en pareja.

### Registros de Decisiones de Arquitectura (ADR)
- [ADR-001: Monorepo TypeScript + Expo Multiplataforma](./docs/adr/ADR-001-stack-monorepo-expo.md)
- [ADR-002: Infraestructura Portable Neon + Cron HTTP vs pg-boss](./docs/adr/ADR-002-infraestructura-portable-neon-cron.md)
- [ADR-003: Conectores Híbridos en 3 Niveles sin Scraping](./docs/adr/ADR-003-conectores-hibridos-read-only.md)
