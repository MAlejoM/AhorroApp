# 03 — Máquinas de Estado del Dominio

Todas las máquinas de estado viven encapsuladas dentro de sus respectivas Entidades o Agregados en `core/src/modules/*/domain/`. Ningún servicio de aplicación ni controlador HTTP puede asignar un campo `status` directamente; toda transición debe pasar por un método de negocio que valida invariantes y emite eventos de dominio.

---

## 1. Etapas del Plan de Ahorro (`SavingsPlanStage`)

Gobierna la estrategia de asignación del bloque de ahorro dentro de un `Workspace`.

```mermaid
stateDiagram-v2
    [*] --> Onboarding
    Onboarding --> BuildingEmergencyFund: defineRuleAndEmergencyGoal
    BuildingEmergencyFund --> Diversifying: emergencyFundThresholdReached
    Diversifying --> BuildingEmergencyFund: emergencyReserveDepleted
    Diversifying --> WealthGrowth: steadyUsdRatioAchieved
    WealthGrowth --> BuildingEmergencyFund: emergencyReserveDepleted
```

### Tabla de Transiciones

| Origen | Evento / Método | Destino | Guardas / Invariantes | Efecto / Evento |
|---|---|---|---|---|
| `[*]` | `createWorkspace` | `Onboarding` | Todo workspace nace con plan inicial | `WorkspaceCreated` |
| `Onboarding` | `configurePlan()` | `BuildingEmergencyFund` | La regla suma `100%` y meta de colchón > 0 | Activa seguimiento de meta líquida |
| `BuildingEmergencyFund` | `evaluateProgress()` | `Diversifying` | Saldo líquido en cuentas FCI/Cash >= `targetEmergencyAmount` | Emite `EmergencyFundThresholdReached`; sugiere split 50% FCI / 50% USD |
| `Diversifying` | `evaluateProgress()` | `WealthGrowth` | Colchón cubierto durante >= 3 meses consecutivos y flujo USD > 0 | Habilita objetivos de mediano/largo plazo |
| `Diversifying` / `WealthGrowth` | `evaluateProgress()` | `BuildingEmergencyFund` | Retiro extraordinario deja reserva líquida < 80% de la meta | Alerta prioritaria de reconstrucción de colchón |

---

## 2. Ciclo de Vida de un Evento de Ingreso (`IncomeEvent`)

Controla el registro, cálculo neto, ejecución de la regla de distribución y actualización del Presupuesto Libre.

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Confirmed: confirmIncome
    Draft --> Cancelled: cancelDraft
    Confirmed --> Allocated: applyAllocationPlan
    Confirmed --> Cancelled: voidIncome
    Allocated --> [*]
    Cancelled --> [*]
```

### Tabla de Transiciones

| Origen | Método | Destino | Guardas / Invariantes | Efecto |
|---|---|---|---|---|
| `[*]` | `createDraft()` | `Draft` | Horas > 0 o monto bruto > 0; moneda válida | Calcula preview neto (comisiones y retenciones) |
| `Draft` | `confirm()` | `Confirmed` | Tipo de cambio vigente asociado si difiere de moneda base | Fija snapshot de cálculo en `Money`; emite `IncomeConfirmed` |
| `Confirmed` | `allocate()` | `Allocated` | Distribución suma exactamente el neto confirmado | Alimenta `FreeSpendingBudget` y registra aportes sugeridos; emite `AllocationExecuted` |
| `Draft` / `Confirmed` | `cancel()` | `Cancelled` | No puede cancelarse un ingreso ya `Allocated` (requiere ajuste compensatorio) | Marca registro como anulado en auditoría |

---

## 3. Conexión Externa Oficial (`ConnectorConnection`)

Gestiona conectores Read-Only de Nivel 1 (Binance y PPI), protegiendo contra permisos excesivos, rate limits y credenciales revocadas.

```mermaid
stateDiagram-v2
    [*] --> PendingValidation
    PendingValidation --> Active: handshakeReadOnlySuccess
    PendingValidation --> InvalidCredentials: authFailedOrWritePermissionsDetected
    Active --> Syncing: triggerSync
    Syncing --> Active: syncSucceeded
    Syncing --> Degraded: transientErrorOrRateLimit
    Degraded --> Syncing: retrySync
    Degraded --> InvalidCredentials: maxRetriesOrRevoked
    Active --> Disconnected: userDisconnect
    Degraded --> Disconnected: userDisconnect
    InvalidCredentials --> PendingValidation: rotateCredentials
    InvalidCredentials --> Disconnected: userDisconnect
    Disconnected --> [*]
```

### Tabla de Transiciones

| Origen | Método | Destino | Guardas / Invariantes | Seguridad / Efecto |
|---|---|---|---|---|
| `[*]` | `register()` | `PendingValidation` | Secreto cifrado con AES-256-GCM antes de persistir | Nunca expone secreto en respuesta |
| `PendingValidation` | `completeValidation()` | `Active` | API responde 200 y `canTrade == false && canWithdraw == false` | Habilita Cron HTTP para esta cuenta |
| `PendingValidation` | `rejectValidation()` | `InvalidCredentials` | Error 401/403 o permisos de escritura detectados | Borra secreto cifrado si hubo rechazo por permisos |
| `Active` / `Degraded` | `startSync()` | `Syncing` | Lock lógico evita dos syncs simultáneos en la misma conexión | Crea `SyncJob` en progreso |
| `Syncing` | `markSuccess()` | `Active` | Saldos normalizados y `ValuationSnapshot` guardado | Reinicia `failureCount = 0`; emite `ConnectorSyncCompleted` |
| `Syncing` | `markTransientFailure()` | `Degraded` | Error 429 / 5xx / timeout y `failureCount < 5` | Incrementa backoff exponencial |
| `Degraded` | `escalateAuthFailure()` | `InvalidCredentials` | `failureCount >= 5` o respuesta 401/403 | Pausa Cron automático; emite `ConnectorCredentialsRejected` |
| `Active` / `Degraded` / `InvalidCredentials` | `disconnect()` | `Disconnected` | Solicitado por dueño del workspace | Destruye `EncryptedSecret`; conserva historial contable anonimizado |

---

## 4. Importación Inteligente (`SmartImportJob`)

Para cuentas Nivel 3 (Mercado Pago, Cocos Capital, extractos bancarios): garantiza que **ninguna extracción automática altere saldos sin confirmación humana**.

```mermaid
stateDiagram-v2
    [*] --> Uploaded
    Uploaded --> Extracting: runParserOrOcr
    Extracting --> PendingReview: extractionCompleted
    Extracting --> Failed: unreadableOrCorruptedFile
    PendingReview --> Confirmed: userConfirmsValues
    PendingReview --> Rejected: userDiscardsImport
    Failed --> Uploaded: reuploadFile
    Confirmed --> [*]
    Rejected --> [*]
```

### Tabla de Transiciones

| Origen | Método | Destino | Guardas / Invariantes | Efecto |
|---|---|---|---|---|
| `[*]` | `createFromUpload()` | `Uploaded` | MIME permitido (`image/*`, `application/pdf`, `text/csv`) y tamaño <= 10 MB | Archivo en R2 bajo prefijo privado |
| `Uploaded` | `startExtraction()` | `Extracting` | Parser seleccionado según formato/institución | Ejecuta parser CSV determinístico u OCR/IA |
| `Extracting` | `completeExtraction()` | `PendingReview` | Al menos 1 saldo o movimiento extraído con `confidenceScore` | Presenta borrador editable al usuario |
| `Extracting` | `failExtraction()` | `Failed` | Timeout, PDF encriptado o sin datos financieros | Permite reintentar o cargar manual |
| `PendingReview` | `confirm()` | `Confirmed` | Usuario validó monto, moneda y fecha | Actualiza `FinancialAccount`, emite `SmartImportConfirmed` y programa limpieza en R2 |
| `PendingReview` | `reject()` | `Rejected` | Sin impacto en saldos | Marca borrador descartado y limpia archivo en R2 |

---

## 5. Invitación a Workspace Compartido (`WorkspaceInvitation`)

Controla el alta segura de la pareja o co-miembro en un `Workspace SHARED`.

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Accepted: inviteeAccepts
    Pending --> Declined: inviteeDeclines
    Pending --> Expired: ttlReached
    Pending --> Revoked: ownerRevokes
    Accepted --> [*]
    Declined --> [*]
    Expired --> [*]
    Revoked --> [*]
```

### Reglas e Invariantes
- Token de invitación único con hash SHA-256 almacenado y expiración por defecto de **72 horas**.
- Al pasar a `Accepted`, crea el `WorkspaceMembership` verificando que el usuario aceptante esté autenticado y que coincida el email invitado (o código de enlace validado).

---

## 6. Solicitud de Eliminación de Cuenta (`AccountDeletionRequest`)

Requisito obligatorio de cumplimiento para **Apple App Store** y **Google Play Store**.

```mermaid
stateDiagram-v2
    [*] --> Requested
    Requested --> Purging: executeDeletionJob
    Purging --> Completed: allPersonalDataRemoved
    Purging --> Failed: storageOrDbError
    Failed --> Purging: retryPurge
    Completed --> [*]
```

### Reglas e Invariantes
1. Al pasar a `Requested`: exige re-autenticación reciente (password o biometría verificada en sesión), revoca de inmediato todos los `RefreshToken` y desconecta todas las `ConnectorConnection`.
2. Durante `Purging`:
   - Elimina secretos cifrados de conectores.
   - Elimina archivos del usuario en Cloudflare R2.
   - Si el usuario era único `OWNER` de un `Workspace SHARED`, transfiere o cierra el espacio según confirmación previa.
   - Borra datos personales (`email`, `name`, `passwordHash`) dejando únicamente trazas anónimas no identificables si existieran logs de auditoría técnica sin PII.
3. Al llegar a `Completed`, envía confirmación final si el email aún estaba pendiente en memoria transitoria y cierra la sesión en el dispositivo.
