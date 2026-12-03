# Fase 5 — Evolución, Inteligencia y Comercialización (Resumen e Ideas)

> Documento resumen para **Notion** con las líneas de crecimiento post-lanzamiento, monetización y preparación para escalar o vender el producto.

---

## 1. Idea Central
Convertir el MVP publicado y validado en un producto comercializable o transferible, sumando automatización proactiva, más conectores locales, autenticación social nativa y modelo de negocio sostenible.

---

## 2. Líneas de Evolución e Ideas de Producto

### A. Experiencia e Inteligencia del Copiloto
- **Notificaciones Push (`expo-notifications`):**
  - Recordatorio mensual al cobrar para ejecutar la regla "Pagate primero".
  - Alerta proactiva cuando la tasa en pesos (FCI) pierde frente a la variación del dólar MEP/Oficial.
  - Aviso cuando se alcanza la meta de colchón o una meta compartida en pareja.
- **Reportes Mensuales Exportables:** Resumen en PDF del patrimonio, tasa de ahorro real y evolución de metas.
- **Asistente de Metas:** Simulador "¿Qué pasa si...?" aplicado a objetivos concretos (viaje, auto, fondo de inversión, reinversión empresarial).

### B. Ecosistema y Acceso
- **Auth Social Nativo:** Google Sign-In + **Sign in with Apple** (obligatorio en iOS en cuanto exista cualquier login social de terceros).
- **Nuevos Conectores Nivel 1/3:** Evaluar **Balanz**, **IOL (InvertirOnline)** y billeteras locales que habiliten APIs oficiales o formatos estandarizados de importación.

### C. Escalabilidad, Monetización y Venta (Data Room)
- **Modelo Freemium / Pro:**
  - *Gratis:* Presupuesto Libre, 1 Workspace, FCI manual, simulador y Smart Import limitado.
  - *Pro (Suscripción):* Conectores automáticos ilimitados (Binance/PPI), Smart Import por IA ilimitado, Workspace pareja + alertas avanzadas y reportes PDF.
  - En mobile, implementar suscripciones con **RevenueCat + Apple/Google In-App Purchases** (requisito de tiendas).
- **Escala de Infraestructura:** Cuando se superen los límites de Free Tier (~200–500 usuarios diarios activos), migrar el mismo contenedor Docker + Postgres a VPS (ej. Dokploy/Hetzner) activando worker `pg-boss` sin cambiar lógica de dominio.
- **Handover Pack (si se vende o transfiere):** Empaquetar arquitectura DDD, manuales, runbooks de deploy, métricas de uso/retención y transferencia limpia de cuentas propias (`MAlejoM`, Neon, Cloudflare, EAS, Play/App Store).

---

## 3. Preguntas Abiertas a Indagar en el Futuro
- ¿Validar demanda orgánica primero (boca a boca / comunidad dev & freelance Argentina) antes de invertir en suscripciones IAP?
- ¿Abrir un plan B2B/equipo para estudios o grupos que liquidan pool de horas en USD (extensión directa del módulo `HOURLY_POOL`)?
