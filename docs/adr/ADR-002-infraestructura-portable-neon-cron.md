# ADR-002: Infraestructura Portable en Neon + Cron HTTP vs Worker `pg-boss` en VPS

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Contexto:** Se evaluó reutilizar el VPS con Dokploy empresarial frente a desplegar en una cuenta personal gratuita (Neon PostgreSQL Free Tier + Fly.io/Render + Cloudflare Pages/R2). Además, se desea que la app sea completamente independiente y fácil de transferir o vender en el futuro.

## Decisión
1. Arrancar en **cuenta personal con costo \$0** usando **Neon PostgreSQL (Free Tier)**, **Fly.io/Render** (contenedor Docker estándar para `back/`), **Cloudflare Pages** (export estático Web) y **Cloudflare R2** (storage privado).
2. Desacoplar la programación de tareas detrás del puerto `IJobTrigger`, implementando en MVP un **endpoint de Cron HTTP firmado con HMAC-SHA256** (invocado cada 6–12 horas por GitHub Actions / Cloudflare Cron) en lugar de un worker `pg-boss` haciendo polling continuo.

## Alternativas Consideradas
1. **Correr `pg-boss` 24/7 contra Neon Free Tier:** Descartada porque el polling constante impide que Neon entre en suspensión (`scale-to-zero`) tras 5 minutos de inactividad, consumiendo las 100 CU-hours gratuitas mensuales en ~4 días.
2. **Desplegar desde el día 1 en Dokploy VPS empresarial:** Descartada como opción inicial para evitar acoplar un proyecto personal/vendible a la infraestructura compartida de clientes (aunque el impacto sería bajo, ~200–250 MB de RAM).

## Consecuencias
- **Positivas:** Costo operativo inicial de **\$0/mes**; aislamiento total respecto a sistemas empresariales; arquitectura 100% Docker/Postgres estándar portable a Dokploy o cualquier cloud si crece el tráfico.
- **Negativas / Mitigación:** Latencia de arranque en frío (~0.5–1.5 s) al despertar Neon tras inactividad; aceptable para una app de ahorro/patrimonio y resoluble con un upgrade de plan o migración a VPS cuando haya tracción.
