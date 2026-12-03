# Fase 2 — Especificación Técnica del MVP Core ("Pagate a vos mismo primero")

> Documento técnico detallado para estudiar, investigar y copiar en **Notion** antes de implementar la **Fase 2**. Cubre todo el núcleo usable a diario por vos y por tu novia como QA: Auth + Biometría + Crypto-Agility Post-Cuántica, Workspaces (`PERSONAL` + `SHARED`), motor de ingresos (`FIXED` y `HOURLY_POOL`), reglas por etapas (`SavingsPlanStage`), Presupuesto Libre Sin Culpa, cuentas FCI con TNA diario, FX híbrido (`DolarApi` + override manual) y Simulador interactivo (`react-native-svg`).

---

## 1. Objetivo y Alcance de la Fase 2

### Qué ENTRA en Fase 2
- **Identidad y Seguridad:** Registro, Login, JWT `HS512` + Refresh Token rotativo, `ScryptPasswordHasher` (`node:crypto`), desbloqueo biométrico local (`expo-local-authentication`) y eliminación de cuenta in-app (`AccountDeletionRequest`).
- **Workspaces y Pareja:** Espacio `PERSONAL` automático al registrarse + espacio `SHARED` con invitaciones por código/email (TTL 72h), metas compartidas con aportes por miembro y presupuesto compartido opcional.
- **Motor de Ingresos (`FIXED` y `HOURLY_POOL`):** Grilla fija editable de proyectos en USD/h, % comisión, % retención/reinversión empresarial (ej. 10%), tipo de cambio con override manual y contador acumulado de aporte reinvertido.
- **Motor de Asignación por Etapas:** Reglas configurables (ej. `20 / 15 / 65`) y máquina de estados `SavingsPlanStage` (`Onboarding` -> `BuildingEmergencyFund` -> `Diversifying` -> `WealthGrowth`).
- **Presupuesto Libre Sin Culpa:** Modo Dual Sin Fricción (gastos rápidos en 2 toques **o** ajuste semanal de saldo real restante) con cálculo de disponible para **hoy** y **esta semana**.
- **Cuentas FCI con TNA Diario + FX Híbrido:** `YieldProfile` con capitalización diaria automática y botón **"Conciliar saldo real"**, más `IFxRateProvider` (DolarApi con caché PostgreSQL y fallback manual).
- **Simulador Interactivo y Alertas:** Proyección a 3, 6, 12 y 24 meses con `react-native-svg` y alerta temprana de cobertura cambiaria (TNA mensual vs variación USD).

### Qué queda FUERA (Fase 3+)
- APIs oficiales Read-Only de **Binance** y **PPI** (Fase 3).
- **Smart Import** por captura de pantalla, PDF y CSV con Cloudflare R2 (Fase 3).
- Google Sign-In y Sign in with Apple (Fase 5).

---

## 2. Módulo 1 — Identidad, Crypto-Agility Post-Cuántica y Compliance In-App

### 2.1. Postura Post-Cuántica Práctica (Crypto-Agility)
El algoritmo cuántico de Shor debilita esquemas asimétricos clásicos (RSA/ECDSA), pero los algoritmos simétricos de 256 bits y funciones hash fuertes mantienen margen de seguridad cuántica (Grover reduce ~256 a ~128 bits efectivos):

| Capa | Algoritmo en Fase 2 | Seguridad Cuántica / Práctica |
|---|---|---|
| **Hashing de Contraseñas** | `scrypt` nativo (`node:crypto`, `N=16384, r=8, p=1, keylen=64`) detrás de `IPasswordHasher` | Memory-hard (resistente a GPU/ASIC), 0 binarios nativos en Alpine/Node 26, formato versionado `scrypt$v1$<salt>$<hash>` |
| **Tokens de Sesión** | JWT simétrico `HS512` (15 min) + Refresh Token aleatorio 256-bit (30 días, hash SHA-256 en DB) | Simétrico de alta entropía; rotación estricta con detección de reuso |
| **Secretos en Reposo** | `AES-256-GCM` (`AesGcmSecretCipher`, ya implementado en Fase 1) | Estándar recomendado post-cuántico para confidencialidad en reposo |
| **Tránsito HTTPS** | TLS 1.3 híbrido (`X25519MLKEM768`) al publicar detrás de Cloudflare | Negociación post-cuántica automática en el edge sin código custom |

### 2.2. Flujo de Autenticación y Biometría
```mermaid
sequenceDiagram
    participant App as Expo Mobile / Web
    participant API as Express AuthController
    participant DB as PostgreSQL

    App->>API: POST /api/auth/login (email, password, deviceLabel)
    API->>DB: Busca User ACTIVE y verifica scrypt
    API->>DB: Crea RefreshToken (hash SHA-256, expira +30d)
    API-->>App: 200 { accessToken (15m), refreshToken, user, workspaces }
    App->>App: Guarda tokens en SecureStore (nativo) o memoria (web)

    Note over App: Al reabrir la app en iOS/Android
    App->>App: Solicita FaceID / Huella (expo-local-authentication)
    App->>API: POST /api/auth/refresh { refreshToken }
    API->>DB: Revoca token anterior y emite nuevo par (rotacion)
```

### 2.3. Eliminación de Cuenta In-App (`AccountDeletionRequest`)
Requisito obligatorio de **Apple App Store** y **Google Play Store**:
1. El usuario abre *Perfil -> Seguridad -> Eliminar mi cuenta* y confirma con su contraseña actual.
2. `POST /api/account/delete` ejecuta la máquina de estados `Requested -> Purging -> Completed`:
   - Revoca de inmediato todos los `RefreshToken` del usuario.
   - Si participa en un `Workspace SHARED`: elimina su membresía si hay otro `OWNER`, o cierra/archiva el espacio si era el único miembro.
   - Elimina datos personales identificables (`email`, `displayName`, `passwordHash`), cuentas privadas, fuentes de ingreso y presupuestos asociados en una transacción Prisma.

---

## 3. Módulo 2 — Workspaces (`PERSONAL` y `SHARED`) con Privacidad en Pareja

### Reglas de Aislamiento
- Todo `User` recibe automáticamente un `Workspace PERSONAL` al registrarse.
- Un usuario puede crear un `Workspace SHARED` (ej. *"Nosotros"*) y generar una `WorkspaceInvitation` con código corto / token (expira en **72 horas**).
- **Privacidad estricta por defecto:** todas las `FinancialAccount` e `IncomeSource` del espacio `PERSONAL` tienen `visibility = PRIVATE_TO_OWNER` y **nunca** son accesibles desde el otro miembro de la pareja.
- En el `Workspace SHARED` conviven:
  - **Metas Compartidas (`SharedGoal`):** nombre (ej. *Viaje*, *Equipamiento hogar*), monto objetivo en `ARS` o `USD`, fecha objetivo y `GoalContribution[]` mostrando cuánto aportó cada miembro.
  - **Presupuesto Compartido Opcional:** pozo común para gastos del hogar/salidas en pareja funcionando con la misma mecánica de Presupuesto Libre.

---

## 4. Módulo 3 — Motor de Ingresos (`FIXED` y `HOURLY_POOL`) y Reglas por Etapas

### 4.1. Fórmula Determinística de `HOURLY_POOL` (con `Money` / `Decimal`)
Reproduce exactamente el esquema real de bolsa horaria en USD con total transparencia:

1. **Valor hora bruto ponderado del equipo (USD/h):**
   $$\text{TarifaBrutaUSD} = \frac{\sum (\text{TarifaProyecto}_i \times \text{HorasFijas}_i)}{\sum \text{HorasFijas}_i}$$
2. **Descuento de comisión comercial (ej. 1,5%):**
   $$\text{TarifaPostComisionUSD} = \text{TarifaBrutaUSD} \times \left(1 - \frac{\text{ComisionPct}}{100}\right)$$
3. **Retención de reinversión empresarial (ej. 10%):**
   $$\text{RetencionEmpresaUSD} = (\text{TarifaPostComisionUSD} \times \text{MisHoras}) \times \frac{\text{RetencionPct}}{100}$$
4. **Neto real en mano (USD y ARS al tipo de cambio de cierre):**
   $$\text{NetoManoUSD} = (\text{TarifaPostComisionUSD} \times \text{MisHoras}) - \text{RetencionEmpresaUSD}$$
   $$\text{NetoManoARS} = \text{NetoManoUSD} \times \text{FxRate}$$

- **Contador de Reinversión Empresa:** cada `IncomeEvent` confirmado suma `RetencionEmpresaUSD` (y su equivalente en ARS) a un contador histórico separado (`companyReinvestmentTotal`), para que tengas trazabilidad de cuánto capital aportaste a la sociedad sin mezclarlo con tu billetera personal.
- **Edición rápida mensual:** la grilla de proyectos queda guardada en `IncomeSource`. Al cobrar un mes nuevo solo cargás tus horas (ej. `37.5`) y confirmás o ajustás manualmente el dólar oficial de cierre.

### 4.2. Motor de Asignación por Etapas (`SavingsPlanStage`)
Al confirmar un `IncomeEvent` (`Draft -> Confirmed -> Allocated`), el motor aplica la `AllocationRule` activa (por defecto configurable, ej. **20% Fijos / 15% Presupuesto Libre / 65% Ahorro**):
- **Etapa 1 — `BuildingEmergencyFund`:** el **100%** del bloque Ahorro se sugiere hacia la cuenta líquida principal (FCI Money Market) hasta alcanzar `targetEmergencyMonths * fixedExpensesReference` (ej. 4 a 6 meses de gastos).
- **Etapa 2 — `Diversifying`:** una vez cubierto el colchón, sugiere dividir el bloque Ahorro (ej. **50% FCI en pesos / 50% USD o activos dolarizados**).
- **Etapa 3 — `WealthGrowth`:** colchón consolidado + flujo dolarizado estable; prioriza crecimiento de patrimonio a mediano/largo plazo.

---

## 5. Módulo 4 — Presupuesto Libre Sin Culpa (Modo Dual Sin Fricción)

Pensado para que administrar el dinero diario tome segundos y no genere abandono:

1. Cuando un ingreso pasa a `Allocated`, el bloque asignado a gustos/gastos variables (`freeSpendingPct`, ej. 15%) crea o recarga el `FreeSpendingBudget` del período mensual vigente en `America/Argentina/Buenos_Aires`.
2. **Dos formas de usarlo (combinables):**
   - **Gasto rápido en 2 toques (`QuickExpense`):** monto + etiqueta opcional (ej. *Cena*, *Super*). Resta directo del disponible.
   - **Conciliación rápida semanal (`BalanceReconciliation`):** el usuario mira su billetera real (ej. Mercado Pago), escribe cuánto le queda para gastar y la app ajusta el disponible restante automáticamente sin pedirle cargar tickets pasados.
3. **Indicadores en pantalla principal:**
   - **Disponible para Hoy** = $\frac{\text{SaldoLibreRestante}}{\text{DíasRestantesDelMes}}$ (o tope semanal restante / días hasta el domingo).
   - **Disponible Esta Semana** = cuota semanal restante según ritmo de gasto real.

---

## 6. Módulo 5 — Cuentas, Rendimiento FCI Automático (`YieldProfile`) y FX Híbrido

### 6.1. Devengamiento Diario FCI sin Cron 24/7
Las cuentas Nivel 2 (FCI Money Market, cuentas remuneradas) almacenan un punto de anclaje (`anchorBalance`, `anchorDate`) y una `annualNominalRate` (ej. `26.00%`):
- Cada vez que se consulta el portfolio (o se genera un snapshot), el dominio calcula en `Dates.ts` los días calendario transcurridos en `America/Argentina/Buenos_Aires`:
  $$\Delta d = \text{daysBetweenArgentinaDates}(\text{anchorDate}, \text{now})$$
  $$\text{SaldoActualEstimado} = \text{anchorBalance} \times \left(1 + \frac{\text{TNA}}{36500}\right)^{\Delta d}$$
- **Conciliar saldo real (1 toque):** si el usuario actualiza el saldo exacto que ve en su app (por feriados o cambio de TNA), la app guarda el nuevo `anchorBalance` y `anchorDate = now` al instante.

### 6.2. Puerto `IFxRateProvider` (DolarApi + Caché + Override)
- Adaptador `DolarApiProvider`: consulta cotizaciones públicas (`oficial`, `mep`, `ccl`, `cripto`) y las persiste en `fx_rates`.
- **Resiliencia y ahorro en Neon:** el caché en DB tiene TTL configurable (ej. 60 minutos en horas hábiles); si la API externa falla, devuelve la última cotización persistida marcando la fecha de actualización.
- En cada `IncomeEvent`, el usuario puede usar la cotización sugerida o ingresar un **override manual** exacto (ej. `$1.618`).

---

## 7. Módulo 6 — Copiloto, Simulador Interactivo (`react-native-svg`) y Alertas

1. **`CompoundProjectionCalculator` (en `@ahorroapp/shared`):**
   - Función pura sin red para que los sliders del simulador respondan a 60 FPS en mobile y web:
     - Inputs: saldo inicial, horas mensuales (`35`–`40`), tarifa neta USD/h, tipo de cambio, porcentaje de ahorro (`50%`–`100%`), TNA del FCI (`26%`) y horizonte (`3`, `6`, `12`, `24` meses).
     - Outputs: tabla mes a mes separando **Capital Aportado** vs **Interés Compuesto Generado** + gráfico apilado/curva renderizado con `react-native-svg`.
2. **Alertas Tempranas del Copiloto (`CoverageAlert`):**
   - **Meta de Colchón Alcanzada:** avisa cuando el saldo líquido iguala el objetivo y ofrece pasar a Etapa `Diversifying`.
   - **Alerta de Cobertura Cambiaria:** compara la tasa efectiva mensual estimada del FCI ($\approx 2.19\%$ a TNA 26%) contra la variación porcentual del dólar de referencia en los últimos 30 días; si el dólar sube más que la tasa en pesos, sugiere priorizar dolarización del excedente.

---

## 8. Migración Prisma Incremental de Fase 2

Se agregan a `core/prisma/schema.prisma` (manteniendo `@db.Decimal(18, 2)` para fiat y `@db.Decimal(18, 6)` para FX/tasas):

| Contexto | Nuevos Modelos Prisma |
|---|---|
| **Identity / Pareja** | `WorkspaceInvitation`, `AccountDeletionRequest` |
| **Income / Allocation** | `SavingsPlan`, `AllocationRule`, `IncomeSource`, `IncomeEvent`, `FreeSpendingBudget`, `QuickExpense` |
| **Portfolio / FX** | `FinancialAccount`, `YieldProfile`, `AssetHolding`, `FxRate`, `ValuationSnapshot` |
| **Pareja / Copiloto** | `SharedGoal`, `GoalContribution`, `CoverageAlert` |

---

## 9. Mapa de Pantallas Mobile / Web (Expo Router)

```text
mobile/src/app/
├── (auth)/
│   ├── login.tsx                 # Email + Password + desbloqueo biometrico
│   ├── register.tsx              # Registro + eleccion de onboarding (Simple vs Completo)
│   └── onboarding.tsx            # Wizard 3 pasos: regla, meta de colchon, primer saldo
├── (tabs)/
│   ├── index.tsx                 # Copiloto (patrimonio ARS/USD, etapa actual, alertas, selector Personal/Pareja)
│   ├── libre.tsx                 # Presupuesto Libre Sin Culpa (Hoy / Semana + gasto rapido / ajustar saldo)
│   ├── ingresos.tsx              # Registrar cobro (Fijo o HOURLY_POOL) + historial + contador reinversion
│   ├── cuentas.tsx               # Cuentas FCI (TNA + conciliar en 1 toque), efectivo, metas compartidas
│   ├── simulador.tsx             # Sliders + grafico SVG de interes compuesto (3/6/12/24m)
│   └── perfil.tsx                # Biometria, espacio en pareja, FX, Eliminar mi cuenta
```

---

## 10. Checklist Secuencial de Implementación y Definition of Done (Notion)

### Checklist de Tareas
- [ ] **2.1 Auth & Compliance:** implementar `ScryptPasswordHasher`, JWT `HS512`, Refresh Token rotativo, bloqueo biométrico y `DELETE /api/account`.
- [ ] **2.2 Workspaces Pareja:** invitaciones `WorkspaceInvitation` (TTL 72h), selector `PERSONAL` / `SHARED`, `SharedGoal` y `GoalContribution`.
- [ ] **2.3 Schema & Repositorios:** crear migración Prisma de Fase 2 y repositorios en `core/src/infrastructure/repositories/` con tests de integración contra Postgres `:5437`.
- [ ] **2.4 Motor Financiero:** implementar entidades `IncomeSource`, `IncomeEvent`, `SavingsPlan`, `AllocationRule`, `FreeSpendingBudget` y `YieldProfile` con cobertura unitaria al 100% en `Money`.
- [ ] **2.5 FX Híbrido:** implementar `DolarApiProvider` + caché PostgreSQL + override manual.
- [ ] **2.6 Simulador & Copiloto:** agregar `CompoundProjectionCalculator` a `@ahorroapp/shared` + gráficos `react-native-svg` + `CoverageAlert`.
- [ ] **2.7 UI Expo (iOS/Android/Web):** construir las 6 pantallas principales con NativeWind v4 y hooks propios (`useApi`, `useMutation`), verificando `expo export --platform web`.
- [ ] **2.8 Validación Real en Pareja:** probar durante al menos 1 ciclo de cobro real con tu novia como QA verificando cálculos y UX diaria.

### Definition of Done (Fase 2)
1. Tests unitarios completos en Vitest de liquidación `HOURLY_POOL` (validando los escenarios reales de 35h / 37,5h / 40h, comisión 1,5% y reinversión 10%), etapas `SavingsPlanStage`, `YieldProfile` y `FreeSpendingBudget`.
2. Tests de integración en Postgres real (`:5437`) para registro/login, rotación de refresh tokens, aislamiento entre espacios `PERSONAL` y `SHARED`, y eliminación de cuenta in-app.
3. App usable en **Expo (teléfono real)** y **Web** sin bugs bloqueantes y validada en uso real por ambos perfiles (Inversor + QA en pareja).
