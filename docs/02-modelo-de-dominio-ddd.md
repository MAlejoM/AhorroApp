# 02 — Modelo de Dominio (Domain-Driven Design)

Este documento define el **Lenguaje Ubicuo**, los **Bounded Contexts**, los **Agregados**, los **Value Objects**, los **Puertos** y los **Eventos de Dominio** de AhorroApp. Todo el modelo está diseñado para residir en `core/src/modules/` sin dependencias de infraestructura.

---

## 1. Mapa de Contextos Delimitados (Bounded Contexts)

```mermaid
flowchart LR
    subgraph Identity["1. Identity & Workspaces"]
        U["User"]
        W["Workspace (PERSONAL / SHARED)"]
        M["WorkspaceMembership"]
        I["WorkspaceInvitation"]
        D["AccountDeletionRequest"]
    end

    subgraph Allocation["2. Income & Allocation Engine"]
        IS["IncomeSource"]
        IE["IncomeEvent"]
        AR["AllocationRule"]
        SP["SavingsPlanStage"]
        FB["FreeSpendingBudget"]
    end

    subgraph Portfolio["3. Portfolio & Accounts"]
        FA["FinancialAccount"]
        AH["AssetHolding"]
        YP["YieldProfile"]
        FX["FxRate"]
        VS["ValuationSnapshot"]
    end

    subgraph Connectors["4. External Connectors & Smart Import"]
        CC["ConnectorConnection"]
        SJ["SyncJob"]
        SI["SmartImportJob"]
    end

    subgraph Copilot["5. Projections & Copilot"]
        CP["CompoundProjection"]
        CA["CoverageAlert"]
    end

    Identity --> Allocation
    Identity --> Portfolio
    Allocation --> Portfolio
    Connectors --> Portfolio
    Portfolio --> Copilot
    Allocation --> Copilot
```

---

## 2. Lenguaje Ubicuo (Glosario Canónico)

| Término | Significado en el Dominio |
|---|---|
| **Workspace** | Contenedor lógico de finanzas. Puede ser `PERSONAL` (privado de un usuario) o `SHARED` (metas/cuentas compartidas en pareja). |
| **IncomeSource** | Fuente recurrente o variable de ingresos (`FIXED` o `HOURLY_POOL` con tarifa USD/h, comisiones y retención empresarial). |
| **IncomeEvent** | Evento concreto de cobro en una fecha determinada; al confirmarse ejecuta el motor de asignación. |
| **AllocationRule** | Regla porcentual que divide un ingreso neto en bloques (`FIXED_EXPENSES`, `FREE_SPENDING`, `SAVINGS`), cuya suma debe ser exactamente `100%`. |
| **SavingsPlanStage** | Etapa estratégica del usuario (`Onboarding`, `BuildingEmergencyFund`, `Diversifying`, `WealthGrowth`) que determina adónde va el bloque `SAVINGS`. |
| **FreeSpendingBudget** | Monto disponible para gastos personales/gustos en el período vigente después de separar fijos y ahorro. |
| **FinancialAccount** | Cuenta o instrumento donde reside capital (FCI, Binance, PPI, Mercado Pago, Cocos, Banco, Efectivo). |
| **YieldProfile** | Perfil de tasa nominal anual (TNA) de una cuenta con rendimiento automático diario (ej. FCI 26% TNA) y fecha de última conciliación. |
| **ConnectorConnection** | Vínculo autenticado Read-Only hacia una API externa oficial (Binance, PPI) con credenciales cifradas. |
| **SmartImportJob** | Proceso de extracción asistida desde captura de pantalla, PDF o CSV que requiere confirmación humana antes de actualizar saldos. |
| **CoverageAlert** | Alerta del copiloto cuando la tasa en pesos pierde frente al dólar o cuando se alcanza un umbral de etapa. |

---

## 3. Value Objects Compartidos (`shared-kernel`)

Todos los Value Objects son **inmutables** y validan sus invariantes en el constructor:

1. **`Money`**:
   - Propiedades: `amount` (decimal exacto, nunca `float`), `currency` (`ARS`, `USD`, `USDT`, `BTC`, etc.).
   - Regla: prohíbe sumar o restar instancias con distinta `currency` sin una conversión explícita mediante `ExchangeRate`.
2. **`Percentage`**:
   - Propiedades: `basisPoints` o `decimal` entre `0` y `100` (o `0` a `1000` si aplica a tasas TNA).
   - Regla: una `AllocationRule` valida que la suma de sus porcentajes sea exactamente `100.00%`.
3. **`ExchangeRate`**:
   - Propiedades: `baseCurrency`, `quoteCurrency`, `rate` (> 0), `source` (`OFICIAL`, `MEP`, `CCL`, `CRYPTO`, `MANUAL`), `observedAt`.
   - Método: `convert(money: Money): Money`.
4. **`DateAR`**:
   - Encapsula fechas calendario y cierres mensuales en zona horaria fija `America/Argentina/Buenos_Aires` (`UTC-3`). Las fechas calendario `YYYY-MM-DD` se interpretan al mediodía local (`15:00Z`) para evitar corrimientos de día/mes.
5. **`EncryptedSecret`**:
   - Representa un payload cifrado (`ciphertext`, `iv`, `authTag`, `keyVersion`); nunca expone texto plano en `toJSON()` ni en logs.

---

## 4. Detalle por Bounded Context (Agregados, Entidades y Puertos)

### 4.1. Identity & Workspaces
- **Agregado raíz `User`:** `id`, `email`, `passwordHash`, `emailVerifiedAt`, `failedLoginAttempts`, `lockedUntil`, `status` (`ACTIVE` | `PENDING_DELETION` | `DELETED`), `biometricsEnabled`.
- **Entidad `AuthActionToken`:** tokens efímeros de un solo uso con hash SHA-256 para verificación de email (`EMAIL_VERIFY`) y recuperación de contraseña (`PASSWORD_RESET`).
- **Agregado raíz `Workspace`:** `id`, `name`, `type` (`PERSONAL` | `SHARED`), `baseCurrency` (`ARS` | `USD`), `canonicalFxRateType` (`OFICIAL` | `MEP` | `CCL` | `CRYPTO`, por defecto `MEP`), `memberships: WorkspaceMembership[]`.
  - *Invariante:* Todo usuario tiene exactamente un `Workspace PERSONAL` al crearse; un `Workspace SHARED` debe tener al menos un miembro con rol `OWNER`. En espacios `SHARED`, solo un `OWNER` puede invitar/revocar miembros, modificar ajustes del espacio o editar `SavingsPlan`, y las cuentas `PRIVATE_TO_OWNER` quedan excluidas del Copiloto y totales compartidos.
- **Entidad `AccountDeletionRequest`:** gestiona la baja in-app exigida por App Store y Play Store, preservando trazabilidad anónima (`userId = null` tras purga) y transfiriendo cuentas `WORKSPACE_SHARED` al miembro restante cuando aplica.

### 4.2. Income & Allocation Engine
- **Agregado raíz `IncomeSource`:**
  - `FIXED`: monto base + moneda + frecuencia.
  - `HOURLY_POOL`: grilla de proyectos (`tarifaUsd`, `horasFijasEquipo`), `comisionVendedorPct` (ej. 1.5%), `retencionEmpresaPct` (ej. 10%), rango horario personal esperado (ej. 35–40h).
- **Agregado raíz `IncomeEvent`:**
  - Estados: `Draft` -> `Confirmed` -> `Allocated` (o `Cancelled`).
  - Al pasar a `Confirmed`, calcula el ingreso neto en mano y genera una propuesta de `AllocationSnapshot` que, al aceptarse, actualiza `FreeSpendingBudget` y registra aportes sugeridos hacia las `FinancialAccount` destino.
- **Agregado raíz `SavingsPlan`:**
  - Contiene `stage: SavingsPlanStage`, `targetEmergencyMonths` (ej. 4 a 6 meses de gastos fijos), `fixedExpensesReference: Money` y la `AllocationRule` vigente.
- **Entidad `FreeSpendingBudget`:**
  - Mantiene el saldo disponible del mes calendario corriente (zona `America/Argentina/Buenos_Aires`), alimentado por los `IncomeEvent`, descontado por `QuickExpense` y conciliable sin bajar de `0`. No acumula saldo entre meses (reinicio mensual en `0`).

### 4.3. Portfolio & Accounts
- **Agregado raíz `FinancialAccount`:**
  - `id`, `workspaceId`, `ownerUserId`, `name`, `institution` (`BINANCE`, `PPI`, `MERCADO_PAGO`, `COCOS`, `BANK`, `CASH`, `OTHER`), `integrationLevel` (`API_READ_ONLY`, `AUTO_YIELD`, `SMART_IMPORT_MANUAL`), `visibility` (`PRIVATE_TO_OWNER` | `WORKSPACE_SHARED`), `currency` (`ARS`, `USD`, `USDT`, `BTC`, `ETH`), `isLiquidEmergency`, `isArchived`.
  - Asocia un `YieldProfile` (`annualNominalRate` `Decimal(18,6)`, `compounding: DAILY`, `anchorBalance` `Decimal(24,8)`, `anchorDate`) aplicable a saldos remunerados en `ARS` y `USDT`.
  - Registra movimientos auditables mediante **`AccountMovement`** (`RECONCILIATION`, `ADJUSTMENT`, `TRANSFER_IN`, `TRANSFER_OUT`), soportando transferencias atómicas entre cuentas del mismo workspace.
  - Valúa tenencias crypto (`BTC`, `ETH`) usando `ICryptoPriceProvider` + cotización canónica del workspace.
  - *Cálculo de devengamiento diario:*
    $$\text{SaldoEstimado}(t) = \text{SaldoConciliado} \times \left(1 + \frac{\text{TNA}}{365}\right)^{\Delta \text{días}}$$
- **Entidad `ValuationSnapshot`:** foto histórica diaria o por evento del patrimonio total del workspace en `ARS` y `USD`, permitiendo graficar evolución sin recalcular todo el historial en cada request.

### 4.4. External Connectors & Smart Import
- **Agregado raíz `ConnectorConnection`:**
  - Vincula un `Workspace` con un proveedor Nivel 1 (`BINANCE` | `PPI`), almacena `EncryptedSecret` y gestiona su máquina de estados (`PendingValidation`, `Active`, `Syncing`, `Degraded`, `InvalidCredentials`, `Disconnected`).
- **Agregado raíz `SmartImportJob`:**
  - Gestiona archivos subidos (captura, PDF, CSV), almacenamiento temporal en R2 (`storageKey`), propuesta extraída por parser/OCR y confirmación humana obligatoria antes de modificar `FinancialAccount`.

### 4.5. Projections & Copilot
- **Servicio de Dominio `CompoundProjectionCalculator`:**
  - Pure function determinística: recibe saldo inicial, aporte mensual estimado, TNA / rendimiento esperado, inflación/devaluación estimada y horizonte (3, 6, 12, 24 meses).
- **Servicio de Dominio `CoverageAlertEvaluator` / `Copilot`:**
  - Evalúa en modo estrictamente solo-lectura (`GET /copilot`) la variación de FX de los últimos 30 días frente a la tasa efectiva mensual de cuentas remuneradas (`FX_COVERAGE_WARNING`), alertas de reserva líquida (`EMERGENCY_FUND_REACHED`, `EMERGENCY_RESERVE_LOW`) y sugiere `suggestedNextStage` sin mutar estado en BD.

---

## 5. Puertos del Dominio (Interfaces Hexagonales)

| Puerto | Responsabilidad | Implementación en Infraestructura |
|---|---|---|
| `IIdentityRepository`, `IAllocationRepository`, `IPortfolioRepository` | Persistencia transaccional de agregados y consultas por contexto | `PrismaIdentityRepository`, `PrismaAllocationRepository`, `PrismaPortfolioRepository` |
| `IPasswordHasher`, `IJwtProvider` | Hashing *memory-hard* y emisión/verificación de JWT | `ScryptPasswordHasher` (`N=32768`), `JwtHs512Provider` |
| `ISecretCipher` | Cifrar y descifrar secretos en reposo con keyring versionado | `AesGcmSecretCipher` (Node `crypto`, AES-256-GCM) |
| `IEmailSender` | Envío transaccional (verificación, reset, invitaciones) | `ResendEmailSender` (prod) / `NoopEmailSender` (dev/test) |
| `IFxRateProvider`, `ICryptoPriceProvider` | Cotizaciones USD/ARS y precios crypto USD (`BTC`, `ETH`) con caché/single-flight | `DolarApiProvider` (caché Postgres), `CoinGeckoCryptoPriceProvider` |
| `IExternalAccountConnector`, `IImportParser`, `IFileStorage` | Conectores Nivel 1 (`Binance`, `PPI`) y Smart Import Nivel 3 (planificados para **Fase 3**) | Adaptadores externos en Fase 3 |
| `IHealthChecker` | Verificación de salud (`app` + `logs` DB) | `PrismaHealthChecker` |

---

## 6. Eventos de Dominio

| Evento | Emisor | Consumidores / Efecto |
|---|---|---|
| `WorkspaceCreated` | `Workspace` | Inicializa `SavingsPlan` en etapa `Onboarding` y categorías base. |
| `IncomeConfirmed` | `IncomeEvent` | Dispara el motor `AllocationEngine` y crea/actualiza `FreeSpendingBudget` del período. |
| `AllocationExecuted` | `IncomeEvent` | Registra aportes objetivo en cuentas de ahorro/inversión y dispara evaluación de etapa. |
| `EmergencyFundThresholdReached` | `SavingsPlan` | Propone transición de `BuildingEmergencyFund` a `Diversifying` y genera notificación al copiloto. |
| `ConnectorSyncCompleted` | `ConnectorConnection` | Actualiza `AssetHolding`, genera `ValuationSnapshot` y limpia estado `Degraded`. |
| `ConnectorCredentialsRejected` | `ConnectorConnection` | Pasa a `InvalidCredentials` y notifica al usuario que renueve su API Key Read-Only. |
| `SmartImportConfirmed` | `SmartImportJob` | Impacta nuevo saldo conciliado en `FinancialAccount` y programa borrado del archivo temporal si aplica. |
| `AccountDeletionRequested` | `AccountDeletionRequest` | Revoca tokens activos, elimina secretos cifrados y ejecuta purga/anonimización transaccional. |
