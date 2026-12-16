# 07 — Esquema Conceptual de Datos

Este documento define el modelo lógico relacional para **PostgreSQL 16 + Prisma 5**. Refleja todos los Bounded Contexts del dominio DDD asegurando soporte nativo para espacios personales y compartidos (`PERSONAL` y `SHARED`), precisión decimal estricta y trazabilidad histórica.

---

## 1. Diagrama Entidad-Relación (`erDiagram`)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "has"
    users ||--o{ auth_action_tokens : "verifies_or_resets"
    users ||--o{ workspace_memberships : "belongs_to"
    users ||--o{ account_deletion_requests : "requests_nullable"
    users ||--o{ goal_contributions : "contributes_nullable"
    workspaces ||--o{ workspace_memberships : "has"
    workspaces ||--o{ workspace_invitations : "sends"
    workspaces ||--o| savings_plans : "owns"
    workspaces ||--o{ shared_goals : "tracks"
    workspaces ||--o{ income_sources : "defines"
    workspaces ||--o{ income_events : "records"
    workspaces ||--o{ free_spending_budgets : "opens"
    workspaces ||--o{ financial_accounts : "contains"
    workspaces ||--o{ connector_connections : "links"
    workspaces ||--o{ smart_import_jobs : "processes"
    workspaces ||--o{ valuation_snapshots : "tracks"
    workspaces ||--o{ coverage_alerts : "receives"

    shared_goals ||--o{ goal_contributions : "receives"
    savings_plans ||--o{ allocation_rules : "uses"
    income_sources ||--o{ income_events : "generates"
    free_spending_budgets ||--o{ quick_expenses : "spends"

    financial_accounts ||--o| yield_profiles : "accrues"
    financial_accounts ||--o{ account_movements : "records"
    financial_accounts ||--o{ asset_holdings : "holds"
    financial_accounts ||--o{ smart_import_jobs : "updates"

    connector_connections ||--o{ sync_jobs : "runs"
    connector_connections ||--o{ financial_accounts : "syncs"
```

---

## 2. Descripción de Tablas Clave por Contexto

### 2.1. Identity & Workspaces
- **`users`**: `id (uuid)`, `email (unique)`, `password_hash`, `display_name`, `status` (`ACTIVE`, `PENDING_DELETION`, `DELETED`), `biometrics_enabled`, `email_verified_at` (`Timestamptz`, nullable), `failed_login_attempts`, `locked_until`, `created_at`, `updated_at`.
- **`refresh_tokens`**: `id`, `user_id`, `family_id`, `token_hash (unique)`, `device_label`, `expires_at`, `revoked_at`, `revoked_reason`.
- **`auth_action_tokens`**: `id`, `user_id`, `purpose` (`EMAIL_VERIFY`, `PASSWORD_RESET`), `token_hash (unique)`, `expires_at`, `consumed_at`, `created_at`.
- **`workspaces`**: `id`, `name`, `type` (`PERSONAL`, `SHARED`), `base_currency` (`ARS`, `USD`), `canonical_fx_rate_type` (`OFICIAL`, `MEP`, `CCL`, `CRYPTO`, default `MEP`), `created_at`.
- **`workspace_memberships`**: `id`, `workspace_id`, `user_id`, `role` (`OWNER`, `MEMBER`), `joined_at`.
- **`workspace_invitations`**: `id`, `workspace_id`, `invited_email`, `token_hash (unique)`, `status` (`Pending`, `Accepted`, `Declined`, `Expired`, `Revoked`), `expires_at`.
- **`account_deletion_requests`**: `id`, `user_id (nullable, onDelete: SetNull)`, `status` (`Requested`, `Purging`, `Completed`, `Failed`), `requested_at`, `completed_at`.
- **`shared_goals`** y **`goal_contributions`**: metas colaborativas en `ARS`/`USD` con aportes auditables (`user_id` nullable con `onDelete: SetNull` para preservar el historial de aportes del compañero si un miembro borra su cuenta).

### 2.2. Income & Allocation Engine
- **`savings_plans`**: `id`, `workspace_id (unique)`, `stage` (`Onboarding`, `BuildingEmergencyFund`, `Diversifying`, `WealthGrowth`), `target_emergency_months`, `fixed_expenses_reference` (`Decimal(18,2)`), `currency`.
- **`allocation_rules`**: `id`, `savings_plan_id`, `name`, `fixed_pct` (`Decimal(5,2)`), `free_spending_pct` (`Decimal(5,2)`), `savings_pct` (`Decimal(5,2)`), `emergency_share_of_savings_pct`, `usd_share_of_savings_pct`, `is_active`.
- **`income_sources`**: `id`, `workspace_id`, `name`, `kind` (`FIXED`, `HOURLY_POOL`), `config_json` (tarifas USD/h, grilla fija de horas, % comisión, % retención reinversión), `currency`.
- **`income_events`**: `id`, `workspace_id`, `income_source_id`, `status` (`Draft`, `Confirmed`, `Allocated`, `Cancelled`), `hours_worked` (`Decimal(8,2)`), `gross_amount` (`Decimal(18,2)`), `deductions_amount` (`Decimal(18,2)`), `net_amount` (`Decimal(18,2)`), `currency`, `fx_rate_used` (`Decimal(18,6)`), `occurred_at`.
- **`free_spending_budgets`** y **`quick_expenses`**: `period_start_date` (`Date`), `period_end_date` (`Date`), `initial_amount` (`Decimal(18,2)`), `remaining_amount` (`Decimal(18,2)`), `currency`, gastos rápidos asociados al período mensual corriente.

### 2.3. Portfolio, Accounts & FX
- **`financial_accounts`**: `id`, `workspace_id`, `owner_user_id`, `connector_connection_id (nullable)`, `name`, `institution`, `integration_level` (`API_READ_ONLY`, `AUTO_YIELD`, `SMART_IMPORT_MANUAL`), `visibility` (`PRIVATE_TO_OWNER`, `WORKSPACE_SHARED`), `currency`, `is_liquid_emergency`, `is_archived`, `last_reconciled_at`.
- **`yield_profiles`**: `id`, `financial_account_id (unique)`, `annual_nominal_rate` (`Decimal(18,6)`), `compounding_mode` (`DAILY`), `anchor_balance` (`Decimal(24,8)`), `anchor_date` (`Timestamptz`).
- **`account_movements`**: `id`, `account_id`, `workspace_id`, `user_id`, `counterparty_account_id (nullable)`, `kind` (`RECONCILIATION`, `ADJUSTMENT`, `TRANSFER_IN`, `TRANSFER_OUT`), `amount` (`Decimal(24,8)`), `balance_after` (`Decimal(24,8)`), `note`, `occurred_at`.
- **`asset_holdings`**: `id`, `financial_account_id`, `symbol` (`ARS`, `USD`, `USDT`, `BTC`, `SPY`, `AL30`, etc.), `asset_type` (`CASH`, `FCI`, `CRYPTO`, `CEDEAR`, `BOND`, `ON`), `quantity` (`Decimal(24,8)`), `valuation_ars` (`Decimal(18,2)`), `valuation_usd` (`Decimal(18,2)`), `updated_at`.
- **`fx_rates`**: `id`, `pair` (`USD_ARS`), `rate_type` (`OFICIAL`, `MEP`, `CCL`, `CRYPTO`, `MANUAL`), `buy_rate` (`Decimal(18,6)`), `sell_rate` (`Decimal(18,6)`), `observed_at`, `fetched_at` — con índice único `(pair, rate_type, observed_at, source)`.
- **`valuation_snapshots`**: `id`, `workspace_id`, `total_ars` (`Decimal(18,2)`), `total_usd` (`Decimal(18,2)`), `liquid_ars` (`Decimal(18,2)`), `captured_at`.

### 2.4. Base de Logs Independiente (`core/prisma/logs/schema.prisma`)
- **`app_logs`**: eventos estructurados de aplicación redactados y persistidos en lote (`AsyncBatchTransport`).
- **`http_request_logs`**: auditoría de tráfico HTTP (`method`, `path`, `status_code`, `duration_ms`, `request_id`).

### 2.5. Connectors, Smart Import & Copilot (Fase 3 + Alertas)
- **`connector_connections`**: `id`, `workspace_id`, `provider` (`BINANCE`, `PPI`), `label`, `status`, `encrypted_credentials_json`, `key_version`, `failure_count`, `last_synced_at`.
- **`sync_jobs`**: `id`, `connector_connection_id`, `trigger_type` (`CRON_HTTP`, `MANUAL`), `status` (`RUNNING`, `SUCCEEDED`, `FAILED`), `started_at`, `finished_at`, `error_code`.
- **`smart_import_jobs`**: `id`, `workspace_id`, `financial_account_id`, `source_format` (`IMAGE`, `PDF`, `CSV`), `storage_key`, `status`, `extracted_payload_json`, `confidence_score`, `created_at`, `confirmed_at`.
- **`coverage_alerts`**: `id`, `workspace_id`, `alert_type`, `severity`, `payload_json`, `acknowledged_at`, `created_at`.

---

## 3. Convenciones de Persistencia y Migraciones

1. **Precisión numérica:** jamás usar `Float` en Prisma para importes, cantidades o tipos de cambio. Usar `@db.Decimal(18, 2)` (fiat), `@db.Decimal(24, 8)` (crypto/cuotapartes) y `@db.Decimal(18, 6)` (FX).
2. **Timestamps vs Fechas Calendario:**
   - Eventos e historial: `@db.Timestamptz(3)` en UTC.
   - Cortes de presupuesto o períodos contables: `@db.Date` interpretado siempre bajo `America/Argentina/Buenos_Aires`.
3. **Migraciones Prisma:** toda alteración de esquema se genera con `prisma migrate dev` en local y se aplica en entornos remotos con `prisma migrate deploy` (nunca `db push` en producción).
4. **Cumplimiento GDPR / Tiendas:** al completarse un `AccountDeletionRequest`, se ejecuta una transacción que revoca/elimina `refresh_tokens`, `auth_action_tokens`, credenciales y datos personales del usuario, transfiere cuentas `WORKSPACE_SHARED` al miembro restante si el espacio compartido sigue activo y conserva `AccountDeletionRequest` y `GoalContribution` históricos con `user_id = null`.
