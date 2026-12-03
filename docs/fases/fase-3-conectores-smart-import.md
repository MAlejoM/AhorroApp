# Fase 3 — Conectores Híbridos y Smart Import (Resumen e Ideas)

> Documento resumen para **Notion** con la visión, ideas clave y puntos a investigar antes de ejecutar la **Fase 3**.

---

## 1. Idea Central
Unificar todo el patrimonio del usuario en un solo lugar (en ARS y USD) **sin scraping y sin carga manual tediosa**, combinando APIs oficiales Read-Only donde existen y carga asistida inteligente donde los bancos/billeteras son cerrados.

---

## 2. Bloques Principales

### A. Nivel 1 — APIs Oficiales Read-Only (`Binance` + `PPI`)
- **Seguridad:** Validación obligatoria en el handshake de que la API Key **no** tiene permisos de trading, transferencias ni retiros; almacenamiento cifrado con `AesGcmSecretCipher` (AES-256-GCM).
- **Binance:** Consulta de saldos Spot + Simple Earn y valuación en USDT/USD/ARS.
- **PPI (Portfolio Personal Inversiones):** Lectura de tenencias locales (CEDEARs, Bonos, ONs, FCI, liquidez ARS/USD).
- **Sincronización amigable con Neon (`Cron HTTP`):** Corrida cada 6–12 hs vía `POST /api/internal/cron/sync-connectors` firmado con HMAC + botón de sync manual con cooldown (ej. 5 min) para no saturar APIs ni CU-hours.

### B. Nivel 3 — Smart Import (`Mercado Pago`, `Cocos Capital`, `Bancos`)
- **Flujo rápido (< 15 seg):** El usuario sube una captura de pantalla, resumen PDF o extracto CSV desde la cámara/galería o web.
- **Storage privado temporal:** Subida a **Cloudflare R2** (10 GB Free Tier) con opción de borrado automático tras confirmar.
- **Extracción híbrida:** Parsers determinísticos para CSV conocidos + OCR/IA multimodal para capturas/PDFs detrás del puerto `IImportParser`.
- **Regla de oro:** Pantalla de revisión humana (`PendingReview -> Confirmed`) obligatoria antes de impactar cualquier saldo.

---

## 3. Ideas y Preguntas Abiertas a Indagar Antes de Ejecutar
- **IP Whitelisting en Binance:** Verificar cómo maneja Binance Read-Only las restricciones de IP si el backend corre en Fly.io/Render con IP dinámica.
- **Sandbox de PPI:** Confirmar requisitos de habilitación de API Key para cuentas individuales de PPI.
- **Formatos reales de extractos:** Recolectar 2 o 3 ejemplos reales anonimizados de CSV/PDF de Mercado Pago y Cocos Capital para diseñar parsers sin costo de IA.
- **Retención de imágenes en R2:** Definir si el usuario quiere guardar comprobantes históricos o purgarlos automáticamente al confirmar.
