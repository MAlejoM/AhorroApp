# Fase 4 — QA en Pareja, Compliance y Publicación en Tiendas (Resumen e Ideas)

> Documento resumen para **Notion** con la estrategia de validación real y salida a **Google Play Store**, **Apple App Store** y **Web**.

---

## 1. Idea Central
Usar **AhorroApp** en el mundo real (vos + tu novia como primera QA) y completar el **PoC Mobile** aprobando el proceso real de revisión de **Apple** y **Google**, dejando documentado el playbook exacto para futuros proyectos.

---

## 2. Bloques Principales

### A. QA Funcional y Estabilidad
- **Uso real en pareja (2–3 semanas):** Validar onboarding diferenciado (Modo Simple vs Completo), carga de gastos sin fricción, metas compartidas, biometría y sincronizaciones.
- **Manejo de red real:** Comportamiento con poca señal (caché visual del último snapshot válido), tokens expirados y reintentos limpios.
- **Observabilidad sin PII:** Reporte básico de crashes/errores técnicos sin enviar saldos ni credenciales.

### B. Activos Legales y Requisitos de Tiendas
- **Web pública de soporte (Cloudflare Pages):** Política de Privacidad, Términos de Uso, Disclaimer Financiero ("herramienta informativa, no asesoramiento regulado") y URL web pública de eliminación de cuenta.
- **Cuenta Demo para Revisores:** Usuario `reviewer@ahorroapp.demo` con datos ficticios y conectores simulados precargados para que Apple y Google prueben toda la app sin tener Binance/PPI.
- **Assets de tienda:** Icono adaptativo, splash screen, capturas en iPhone 6.7" y Android Phone.

### C. Distribución con EAS (`preview` -> `production`)
- **Android (Google Play Console — USD 25 único pago):**
  - Build `.aab` con `eas build -p android`.
  - Si se usa cuenta personal nueva: **Prueba Cerrada obligatoria con 12 testers durante 14 días continuos** antes de Producción.
- **iOS (Apple Developer — USD 99/año):**
  - Beta real con tu novia y equipo vía **TestFlight**.
  - Validación de `Info.plist` (`NSFaceIDUsageDescription`, cámara/galería), `PrivacyInfo.xcprivacy` y flujo in-app de "Eliminar mi cuenta".
- **Web:** Deploy estático de `mobile/dist` en **Cloudflare Pages** con HTTPS y TLS 1.3 híbrido.

---

## 3. Ideas y Preguntas Abiertas a Indagar Antes de Ejecutar
- **Titularidad de cuentas de tienda:** ¿Publicar bajo cuenta personal independiente (mejor si se vende a futuro) o cuenta de organización (evita los 14 días / 12 testers en Play Store)?
- **Reclutamiento de los 12 testers:** Armar con anticipación la lista de 12 emails de confianza si se va por cuenta personal de Google Play.
- **Identidad visual final:** Definir paleta, tipografía y nombre definitivo en tiendas antes de generar el primer `.aab`/`.ipa`.
