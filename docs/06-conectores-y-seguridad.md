# 06 — Conectores Híbridos y Seguridad

## 1. Arquitectura Híbrida de Conectores en 3 Niveles

En Argentina y LatAm no existe un estándar regulado de *Open Banking* que obligue a todas las billeteras y brokers a ofrecer APIs personales para terceros. Para entregar valor real **sin recurrir a scraping ni poner en riesgo las cuentas de los usuarios o la aprobación en Play Store / App Store**, AhorroApp implementa tres niveles complementarios detrás de interfaces de dominio:

| Nivel | Mecanismo | Plataformas Cubiertas (MVP / Fase 3) | Experiencia de Usuario | Riesgo Legal / Tiendas |
|---|---|---|---|---|
| **Nivel 1: API Oficial Read-Only** | Integración REST oficial firmada con credenciales de **solo lectura** | **Binance** (Spot + Simple Earn), **PPI** (Portfolio Personal Inversiones) | Automático cada 6–12 hs vía Cron HTTP + botón de sync manual | **Nulo** (APIs oficiales públicas para clientes) |
| **Nivel 2: Rendimiento Automático** | Cuenta con `YieldProfile` (TNA) y capitalización diaria calculada en dominio | **FCI Money Market** (Mercado Pago FCI, Ualá, Naranja X, fondos bancarios), Plazos Fijos | El saldo crece solo día a día; el usuario concilia el monto exacto en 1 toque | **Nulo** |
| **Nivel 3: Smart Import Asistido** | Subida de captura de pantalla, resumen PDF o CSV con parser/OCR + confirmación humana | **Mercado Pago**, **Cocos Capital**, bancos tradicionales, resúmenes de tarjeta | Sube captura o extracto -> revisa borrador -> confirma en 1 toque | **Nulo** (el usuario provee su propio documento) |

> [!WARNING]
> **Política estricta anti-scraping:** Queda prohibido implementar headless browsers, ingeniería inversa de apps privadas o almacenar usuarios/contraseñas bancarias para simular sesiones. Todo acceso automático debe ocurrir exclusivamente vía credenciales API Read-Only oficiales emitidas por el propio usuario.

---

## 2. Diseño Técnico de los Conectores Nivel 1

### 2.1. Handshake y Verificación Obligatoria de Permisos Read-Only
Antes de pasar una `ConnectorConnection` de `PendingValidation` a `Active`:
1. El adaptador consulta los metadatos de permisos de la credencial (en Binance, endpoint de restricciones de API Key; en PPI, verificación de alcance de token/cuenta).
2. **Regla de rechazo automático:** si la API Key tiene habilitado `enableSpotAndMarginTrading`, `enableWithdrawals`, `enableFutures` o cualquier permiso de movimiento de fondos, **el backend rechaza la vinculación**, no persiste el secreto y pide al usuario desmarcar esos permisos en su exchange/broker.
3. En la UI (`mobile/`), se muestra un tutorial visual claro de qué casillas dejar **desmarcadas** antes de pegar la clave.

### 2.2. Encriptación en Reposo (AES-256-GCM)
Las credenciales de terceros (`apiKey`, `apiSecret`, tokens) nunca se guardan en texto plano:

```text
[Texto plano JSON de credencial]
       │
       ├──► AES-256-GCM (MASTER_ENCRYPTION_KEY 32 bytes + IV aleatorio 12 bytes por registro)
       │
       ▼
{ keyVersion: 1, iv: "<base64>", authTag: "<base64>", ciphertext: "<base64>" }
```

- **IV único por operación:** jamás se reutiliza un IV con la misma clave.
- **`keyVersion`:** permite rotar `MASTER_ENCRYPTION_KEY` sin downtime mediante migración progresiva.
- **Mínima exposición:** el payload descifrado solo existe en memoria RAM durante el request de validación o el ciclo del `SyncJob`, y el objeto jamás implementa serialización hacia respuestas HTTP o logs.

---

## 3. Diseño Técnico del Nivel 3 (Smart Import)

1. El usuario selecciona imagen (galería/cámara), PDF o CSV en la app mobile/web.
2. El backend valida tipo MIME real (magic bytes), tamaño máximo (10 MB) y sube el archivo a un prefijo privado en **Cloudflare R2** (`workspaces/<workspaceId>/imports/<jobId>`).
3. Pipeline `IImportParser`:
   - **CSV:** parseo determinístico sin costos externos ni alucinaciones.
   - **Imagen / PDF:** extracción estructurada devolviendo `{ institutionDetected, totalBalance, currency, holdings[], confidenceScore }`.
4. **Confirmación humana obligatoria (`PendingReview` -> `Confirmed`):** ningún monto extraído por OCR/IA puede modificar un saldo contable sin aprobación explícita del usuario en pantalla.
5. **Higiene de privacidad:** una vez confirmado o descartado el `SmartImportJob`, el archivo temporal en R2 puede eliminarse automáticamente (configurable por preferencia de retención, por defecto borrado inmediato tras confirmación para minimizar superficie de datos sensibles).

---

## 4. Modelo de Amenazas y Controles (Threat Model)

| Amenaza | Vector | Control Implementado en AhorroApp |
|---|---|---|
| **Robo de API Keys en DB** | SQL Injection o dump de base de datos filtrado | ORM Prisma parametrizado + cifrado AES-256-GCM con `MASTER_ENCRYPTION_KEY` aislada en variables de entorno del backend |
| **Uso malicioso de API Key filtrada** | Atacante intenta operar o retirar fondos del usuario | Rechazo en el onboarding de cualquier key que no sea estrictamente **Read-Only** |
| **Abuso de endpoints de Cron** | Tercero invoca `/api/internal/cron/*` para saturar Neon/APIs | Firma HMAC-SHA256 con `CRON_SECRET` + timestamp window <= 5 minutos + `SyncJob` idempotente |
| **Fuga de tokens en dispositivo perdido** | Acceso físico al teléfono | Tokens en `expo-secure-store` (Keychain/Keystore hardware) + bloqueo biométrico opcional al abrir la app |
| **Fuga de datos sensibles en logs** | Logging accidental de headers o cuerpos con credenciales | Middleware `requestLogger` con redacción explícita de `authorization`, `apiKey`, `apiSecret`, `password`, `refreshToken` |
| **Ataque de fuerza bruta en login** | Intentos automatizados de contraseña | Rate limiting estricto por IP + usuario (`RATE_LIMIT_LOGIN_MAX = 5` intentos / ventana) y hashing `scrypt` (`node:crypto`) detrás de `IPasswordHasher` |

---

## 5. Postura Post-Cuántica Práctica (Crypto-Agility)

AhorroApp adopta criterios de resistencia cuántica prácticos desde su diseño sin sumar fragilidad de compilación nativa:

1. **En reposo y autenticación:** **AES-256-GCM** (`AesGcmSecretCipher`), **HMAC-SHA256/512** (Cron guard y JWT `HS512`) y **`scrypt`** (*memory-hard* nativo de `node:crypto`) mantienen margen de seguridad frente al algoritmo de Grover (256 bits simétricos / 128 bits efectivos post-cuánticos).
2. **Crypto-agility:** tanto `EncryptedPayload` (`keyVersion`) como `IPasswordHasher` (`scrypt$v1$...`) versionan el algoritmo por registro, permitiendo rotar o migrar algoritmos sin cortes ni downtime.
3. **En tránsito:** al servir backend y web detrás de Cloudflare, **TLS 1.3 con intercambio de claves híbrido post-cuántico (`X25519MLKEM768`)** protege automáticamente contra ataques *"Harvest Now, Decrypt Later"*.
