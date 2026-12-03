# 08 — Checklist de Compliance: Google Play Store y Apple App Store

Uno de los objetivos clave de **AhorroApp** es servir como **PoC real de publicación en tiendas**. Este documento centraliza los requisitos obligatorios que verifican los equipos de revisión de Google y Apple para evitar rechazos.

---

## 1. Requisitos Transversales (Ambas Tiendas)

### 1.1. Eliminación de Cuenta Obligatoria (In-App + Web)
- **Apple App Store (Guideline 5.1.1(v)):** Toda app que permita crear una cuenta debe permitir iniciar su **eliminación permanente dentro de la propia app**, de forma clara y accesible (ej. *Perfil -> Seguridad -> Eliminar mi cuenta*).
- **Google Play Store (Data Deletion Policy):** Además de la opción in-app, exige publicar una **URL web pública** donde un usuario pueda solicitar la eliminación de su cuenta y datos sin tener la app instalada (se alojará en la web estática de Cloudflare Pages).

### 1.2. Política de Privacidad y Disclaimer Financiero
- **Política de Privacidad pública (HTTPS):** Debe detallar exactamente qué datos se recolectan (email, datos financieros cargados por el usuario, imágenes temporales de Smart Import), cómo se cifran (AES-256-GCM en tránsito TLS y en reposo) y que **no se venden ni comparten datos financieros con anunciantes**.
- **Disclaimer Financiero explícito:**
  - Mostrar en el onboarding y en la sección legal que AhorroApp es una **herramienta informativa de organización personal** y **no constituye asesoramiento financiero, bursátil ni impositivo regulado** (no opera fondos de terceros ni intermedia órdenes).

### 1.3. Cuenta Demo para Revisores (App Review)
- Tanto Apple como Google prueban manualmente la app. Como los revisores no tienen cuentas reales de Binance Argentina ni PPI:
  - Crear un **usuario demo precargado** (`reviewer@ahorroapp.demo`) con datos ficticios realistas (ingresos variables, FCI simulado, metas compartidas y conectores en modo lectura simulado) y documentar sus credenciales en el formulario de envío (*App Review Information* / *App Access*).

---

## 2. Google Play Console (Android)

| Ítem | Estado / Acción Requerida | Notas Prácticas |
|---|---|---|
| **Cuenta Developer** | Registro USD 25 (pago único) | Si es cuenta **personal** nueva (creada después de nov 2023), aplica prueba cerrada obligatoria. Si es **organización** (con D-U-N-S), no requiere los 12 testers. |
| **Closed Testing (12 testers / 14 días)** | Reclutar mínimo 12 personas con Gmail | Deben aceptar el opt-in y mantener la app instalada/activa durante **14 días continuos** antes de habilitar el botón "Solicitar acceso a Producción". |
| **Target API Level** | Cumplir nivel de API vigente | Expo SDK actualizado compila por defecto al `targetSdkVersion` exigido por Google. |
| **Data Safety Form** | Declarar cifrado en tránsito y borrado | Marcar: datos financieros e info personal cifrados en tránsito; el usuario puede solicitar eliminación; no se comparten con terceros para publicidad. |
| **Declaración de App Financiera** | Seleccionar categoría Finanzas / Gestión | Aclarar que no otorga préstamos personales ni opera criptoactivos directamente (solo lectura informativa). |
| **Android App Bundle (`.aab`)** | Compilar vía `eas build -p android` | Google Play exige `.aab` firmado con Play App Signing (EAS lo gestiona automáticamente). |

---

## 3. Apple App Store Connect (iOS)

| Ítem | Estado / Acción Requerida | Notas Prácticas |
|---|---|---|
| **Apple Developer Program** | Suscripción anual USD 99 | Necesaria para emitir certificados de distribución, TestFlight externo y publicar en App Store. |
| **Textos de Permisos (`Info.plist`)** | Redactar propósitos claros en español | `NSFaceIDUsageDescription` ("Usamos Face ID para proteger el acceso a tu información financiera"), `NSCameraUsageDescription` y `NSPhotoLibraryUsageDescription` ("Para escanear capturas o comprobantes en Smart Import"). |
| **Privacy Manifest (`PrivacyInfo.xcprivacy`)** | Verificar APIs declaradas en Expo | Obligatorio si algún SDK nativo accede a `UserDefaults` o almacenamiento local (Expo SDK moderno lo genera, validar antes de enviar). |
| **Sign in with Apple (Condicional)** | No requerido en MVP | En MVP usamos solo Email + Password + Biometría local. **Regla crítica:** en cuanto se agregue Google Sign-In en Fase 5, **es obligatorio** incluir Sign in with Apple en la misma pantalla (Guideline 4.8). |
| **Pagos / Monetización (Guideline 3.1.1)** | Sin links de pago externo en MVP | El MVP es gratuito. Si en Fase 5 se cobra suscripción dentro de la app mobile, usar Apple In-App Purchase (ej. RevenueCat). |
| **TestFlight** | Distribución beta para QA en pareja | Permite probar en iPhones reales (vos y tu novia) hasta 90 días por build antes de enviar a producción. |

---

## 4. Checklist Pre-Envío a Revisión (Release Gate)

- [ ] Versión de `app.config.ts` (`version` y `buildNumber` / `versionCode`) incrementada.
- [ ] Cuenta demo `reviewer@ahorroapp.demo` probada en build de producción (no apunta a `localhost`).
- [ ] Botón **"Eliminar mi cuenta"** probado de punta a punta en el dispositivo.
- [ ] Política de Privacidad y URL de eliminación de cuenta accesibles vía HTTPS sin login.
- [ ] Capturas de pantalla reales (sin placeholders ni texto cortado) y descripción honesta de las capacidades Read-Only.
