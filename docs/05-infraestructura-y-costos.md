# 05 — Infraestructura Portable y Análisis de Costos

Este documento compara la topología **portable de costo cero (Target Inicial)** frente a la alternativa de hostear en el **VPS con Dokploy de Geiko**, explicando las restricciones técnicas reales (como las horas de cómputo de Neon) y la proyección de costos conforme crece la app.

---

## 1. Decisión Estratégica: Independencia + Portabilidad Total

Para mantener **AhorroApp** aislada de la infraestructura de clientes de Geiko —y lista para transferir o vender a un tercero sin dependencias cruzadas— el despliegue inicial se diseña con **contenedores Docker estándar y servicios gestionados en capa gratuita**, manteniendo compatibilidad total con Dokploy si alguna vez se decide moverla a un VPS.

```mermaid
flowchart TB
    subgraph Users["Usuarios"]
        IOS["iOS App (App Store)"]
        AND["Android App (Play Store)"]
        WEB["Navegador Web"]
    end

    subgraph Cloudflare["Cloudflare (Free Tier)"]
        CFP["Cloudflare Pages (Expo Web Static)"]
        R2["Cloudflare R2 (10 GB Free)"]
    end

    subgraph Compute["Compute Backend"]
        API["Contenedor Docker Express (Fly.io / Render)"]
        GH["GitHub Actions / Cloudflare Cron (cada 6-12h)"]
    end

    subgraph Database["Base de Datos"]
        NEON["Neon PostgreSQL 16 (Free Tier: 0.5 GB / 100 CU-h)"]
    end

    IOS --> API
    AND --> API
    WEB --> CFP
    CFP --> API
    GH -->|"POST /api/internal/cron/*"| API
    API -->|"Prisma Pooler"| NEON
    API -->|"S3 Privado"| R2
```

---

## 2. Comparativa: Cuenta Personal (Costo \$0) vs VPS de Geiko (Dokploy)

| Dimensión | Cuenta Personal Gratuita (Elegida) | VPS Geiko / Dokploy (Alternativa) |
|---|---|---|
| **Base de Datos** | **Neon Free Tier** (2 bases: `ahorroapp` + `ahorroapp_logs` con `AsyncBatchTransport` event-driven y purga > 30d; 0.5 GB / 100 CU-h/mes) | Postgres `16-alpine` ya corriendo (2 bases, ~30 MB RAM extra) |
| **Backend API** | **Fly.io** o **Render** en Docker (\$0 / tier bajo) | Contenedor `back` en `dokploy-network` (~100 MB RAM) |
| **Frontend Web** | **Cloudflare Pages** (export estático Expo, \$0 ilimitado) | Nginx / contenedor en Dokploy o Cloudflare Pages |
| **Jobs Programados** | **Cron HTTP firmado** cada 6–12 hs (GitHub Actions / CF Cron) | Worker `pg-boss` continuo (~70 MB RAM) |
| **Impacto en VPS Geiko** | **0% CPU / 0 MB RAM / 0 riesgo sobre clientes** | ~200–250 MB RAM totales + tráfico compartido |
| **Portabilidad / Venta** | **100% transferible** (cuenta propia separada) | Requiere extraer base y webhooks del VPS empresarial |
| **Latencia Cold Start** | ~500 ms–1.5 s al despertar Neon tras inactividad | 0 ms (siempre encendido 24/7) |

### ¿Por qué NO usar `pg-boss` con polling contra Neon Free Tier?
- **El límite de Neon Free Tier:** incluye **100 Compute-Unit hours (CU-h)** por mes y suspende automáticamente la base de datos tras **5 minutos de inactividad** (`scale-to-zero`).
- **El problema del polling:** `pg-boss` consulta a PostgreSQL cada pocos segundos para buscar jobs pendientes. Si un worker hace polling 24/7, la base de Neon **nunca entra en suspensión** y consume ~720 horas de cómputo al mes (con 0.25 CU = ~180 CU-h), agotando el cupo gratuito en la **primera semana**.
- **Nuestra solución (`IJobTrigger`):** el dominio invoca trabajos programados mediante endpoints internos HTTP protegidos por firma HMAC (`/api/internal/cron/sync-connectors`, `/api/internal/cron/fx-rates`). Un cron externo los dispara cada 6 o 12 horas: Neon despierta, sincroniza en pocos segundos y vuelve a dormir. Si el proyecto migra a un VPS con Dokploy en el futuro, basta activar el adaptador `PgBossTrigger` sin tocar el dominio ni el frontend.

---

## 3. Análisis Detallado de Costos por Escala

### Costos Fijos de Tiendas Mobile (Independientes del Hosting)
- **Google Play Console:** USD 25 (pago único de por vida).
- **Apple Developer Program:** USD 99 / año (obligatorio para distribuir en App Store y TestFlight externo).
- **Expo EAS Free Tier:** incluye cuota mensual gratuita de builds (aprox. 30 builds/mes entre Android e iOS; suficiente para desarrollo y releases mensuales).

### Costo Mensual de Infraestructura Cloud Según Escala

| Escala | Usuarios Activos | Base de Datos | Backend API | Storage R2 + Web | Costo Cloud Mensual Estimado |
|---|---|---|---|---|---|
| **Etapa PoC / Pareja** | 2 – 50 | Neon Free (\$0) | Fly.io / Render Free (\$0) | Cloudflare Free (\$0) | **\$0 / mes** |
| **Tracción Temprana** | 50 – 1.000 | Neon Launch (~USD 19) o VPS Hetzner/DO (~USD 6) | Contenedor 512 MB (~USD 5–7) | Cloudflare Free (\$0) | **USD 12 – 26 / mes** |
| **Producto Comercial** | 1.000 – 10.000 | Postgres gestionado / VPS dedicado (~USD 20–40) | 2 réplicas API + Worker `pg-boss` (~USD 20) | R2 + CDN (~USD 2–5) | **USD 42 – 65 / mes** |

> [!TIP]
> A partir de ~200–500 usuarios activos diarios o si se requiere latencia cero sin *scale-to-zero*, un **VPS único con Dokploy** (ej. 2 vCPU / 4 GB RAM a ~USD 6–12/mes) resulta más económico por usuario que escalar serverless por consumo, y el proyecto ya está preparado para correr allí con `docker-compose` sin cambios de código.

---

## 4. Checklist de Portabilidad (Listo para Migrar o Vender)

1. **Cero dependencias propietarias en el código:** no se usan SDKs exclusivos de Neon, Vercel, Supabase ni Firebase Auth/Firestore. Todo usa **PostgreSQL estándar**, **S3 estándar** y **Docker estándar**.
2. **Variables de entorno declarativas:** cualquier proveedor nuevo solo requiere inyectar `DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECRET`, `MASTER_ENCRYPTION_KEY`, `CRON_SECRET` y credenciales S3 (`R2_*`).
3. **Separación de cuentas desde el día 1:** repositorio bajo perfil personal (`MAlejoM/AhorroApp`), sin secretos compartidos con proyectos de Geiko.
