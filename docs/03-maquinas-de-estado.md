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
| `Onboarding` | `configureRule()` | `BuildingEmergencyFund` | La regla suma `100%` y meta de colchón > 0 | Activa seguimiento de meta líquida |
| `BuildingEmergencyFund` | `confirmSavingsPlanStage()` | `Diversifying` | Copiloto detecta cobertura >= meta (`suggestedNextStage` en lectura) y el `OWNER` confirma transición vía `POST /savings-plan/stage` | Emite `EmergencyFundThresholdReached`; habilita split FCI / USD |
| `Diversifying` | `confirmSavingsPlanStage()` | `WealthGrowth` | Colchón cubierto y confirmación explícita del `OWNER` | Habilita objetivos de mediano/largo plazo |
| `Diversifying` / `WealthGrowth` | `confirmSavingsPlanStage()` | `BuildingEmergencyFund` | Reserva líquida < 80% de la meta y confirmación del usuario | Alerta prioritaria de reconstrucción de colchón |

> [!NOTE]
> `GET /api/workspaces/:workspaceId/copilot` es estrictamente de solo lectura: calcula `suggestedNextStage` sin mutar `SavingsPlan.stage` en base de datos hasta que el usuario confirma por `POST /api/workspaces/:workspaceId/savings-plan/stage`.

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
- Token de invitación aleatorio criptográfico (128 bits) almacenado únicamente como hash SHA-256 (`tokenHash`), con expiración por defecto de **72 horas**; solo el `OWNER` del workspace puede emitir o revocar invitaciones.
- Al pasar a `Accepted`, crea el `WorkspaceMembership` verificando que el usuario aceptante esté autenticado y que su email coincida con `invitedEmail`.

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
1. Al pasar a `Requested`: exige re-autenticación por contraseña, revoca de inmediato todos los `RefreshToken` (`revokedReason = ACCOUNT_DELETED`) y desconecta futuras `ConnectorConnection`.
2. Durante `Purging`:
   - Si el usuario tenía cuentas `WORKSPACE_SHARED` en un espacio compartido con otro miembro activo, transfiere la titularidad operativa (`ownerUserId`) a un miembro restante.
   - Si no quedan otros miembros en un workspace `SHARED`, se eliminan sus registros asociados; los aportes históricos previos (`GoalContribution`) y el registro `AccountDeletionRequest` conservan trazabilidad anónima con `userId = null` (`onDelete: SetNull`).
   - Elimina credenciales, `AuthActionToken`, sesiones y al usuario (`users` row deleted) dejando trazabilidad auditable sin PII.
3. Al llegar a `Completed`, limpia la cookie `ahorro_rt` en Web y fuerza el cierre de sesión local en el dispositivo.

---

## 7. Sesiones (`RefreshToken`) y Tokens de Acción (`AuthActionToken`)

- **Rotación de `RefreshToken`:** cada token pertenece a un `familyId` con hash SHA-256 en base de datos y fecha de expiración. Al rotar con `POST /api/auth/refresh`, la operación ocurre dentro de una transacción atómica (`$transaction`) marcando el token previo con `revokedReason = 'ROTATED'`. Si se detecta reutilización de un token ya rotado, se revoca toda la familia (`REUSE_DETECTED`) y se responde `401`. Al cerrar sesión (`POST /api/auth/logout`) o cambiar contraseña (`PASSWORD_CHANGE`), se revoca explícitamente.
- **Tokens efímeros (`AuthActionToken`):** propósitos `EMAIL_VERIFY` (24h) y `PASSWORD_RESET` (1h), emitidos por `IEmailSender`, almacenados con hash SHA-256 y marcados `consumedAt` de un solo uso al validarse.
