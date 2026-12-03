# 01 — Visión, Producto y Diferenciador de Mercado

## 1. Propósito del Proyecto

**AhorroApp** nace para resolver dos necesidades concretas de forma simultánea:

1. **Necesidad de producto real (uso personal + pareja + escalabilidad comercial):**
   Construir una herramienta financiera diseñada para la economía bimonetaria (ARS / USD) y las plataformas reales de Argentina/LatAm, que resuelva tanto a quien cobra ingresos variables y busca maximizar su cartera de inversión, como a quien necesita ordenar gastos cotidianos sin la fricción de registrar cada compra en una planilla.
2. **Prueba de Concepto (PoC) de ingeniería móvil:**
   Validar de punta a punta el ciclo completo de una aplicación React Native multiplataforma (iOS, Android y Web), pasando por arquitectura DDD profesional, cifrado de credenciales, compilación con EAS y aprobación en **Google Play Store** y **Apple App Store**.

---

## 2. El Problema de las Apps Tradicionales

Las aplicaciones de finanzas personales más populares (Wallet, Spendee, Monefy, Money Manager o planillas de Excel) fallan por tres motivos estructurales:

1. **Miran hacia atrás, no hacia adelante:** Obligan al usuario a anotar cada café o compra en el supermercado después de gastar. Quien ya tiene el hábito no necesita tanto control micro; quien no tiene el hábito abandona la app a las dos semanas por agotamiento.
2. **Ignoran la dinámica bimonetaria e inflacionaria:** Tratan el peso y el dólar como etiquetas estáticas, no calculan rendimiento diario de Fondos Comunes de Inversión (FCI Money Market) ni comparan si la tasa en pesos le está ganando o perdiendo a la cotización del dólar.
3. **Desconexión total con brokers y billeteras locales:** No integran de forma nativa plataformas como **PPI**, **Binance**, **Mercado Pago** o **Cocos Capital**, dejando el patrimonio fragmentado en cuatro o cinco apps distintas.

---

## 3. Propuesta de Valor: "Copiloto de Ahorro e Inversión"

AhorroApp invierte el flujo tradicional bajo el principio **"Pagate a vos mismo primero"**:

1. **Apenas entra un ingreso** (fijo o variable por horas/dólar), la app ejecuta tu regla de asignación por etapas.
2. **Separa primero el ahorro y los compromisos fijos**, enviando el dinero a tu colchón de liquidez (FCI) o a tu cartera dolarizada según en qué etapa estés.
3. **Calcula tu Presupuesto Libre Sin Culpa:** el saldo restante se divide en un límite mensual, semanal y diario claro. Mientras respetes ese tope, podés gastar sin culpa y sin obligación de cargar cada ticket.
4. **Unifica tu patrimonio en ARS y USD** combinando APIs oficiales Read-Only, cuentas con devengamiento diario de TNA e importación asistida por captura/PDF/CSV.

### Matriz Comparativa de Diferenciación

| Capacidad | Apps Clásicas de Gastos | Planillas (Excel/Sheets) | AhorroApp |
|---|---|---|---|
| **Foco temporal** | Pasado (registro de gastos) | Mixto (manual y frágil) | **Futuro** (asignación al cobrar + proyección) |
| **Ingresos variables USD/hora** | No soportado | Manual con fórmulas | **Nativo** (tarifas, pool de horas, comisiones, % reinversión) |
| **Reglas dinámicas por etapas** | Regla fija 50/30/20 | Manual | **Motor por etapas** (Colchón FCI -> Diversificación USD) |
| **Fricción para controlar gastos** | Alta (cargar cada gasto) | Muy alta | **Baja** (Presupuesto Libre diario/semanal) |
| **Cuentas FCI con TNA** | Saldo estático | Manual | **Devengamiento diario automático + conciliación rápida** |
| **Conectividad Brokers/Crypto** | Nula en LatAm | Nula | **Híbrida en 3 niveles** (Binance/PPI API + Smart Import) |
| **Finanzas en pareja** | Limitada o paga | Compartir archivo | **Workspaces `PERSONAL` + `SHARED`** |

---

## 4. Arquetipos de Usuario (Personas)

### Arquetipo A — Perfil Ingresos Variables & Inversión (Uso Primario)
- **Contexto:** Trabaja por proyectos/horas en USD dentro de un esquema colaborativo (pool de horas, comisiones comerciales y retención de reinversión empresarial, por ejemplo 10%). Tiene pocos gastos fijos, quiere maximizar su tasa de ahorro (60%–65%) y combinar liquidez en FCI (ej. 26% TNA) con cobertura en dólares.
- **Dolor:** Calcular a mano cuánto le corresponde neto en pesos cada mes según las horas trabajadas y el dólar del cierre, proyectar cuánto va a acumular en 6–12 meses y consolidar lo que tiene disperso entre FCI, Binance y brokers.
- **Qué valora de AhorroApp:**
  - Simulador de ingresos por horas/tarifas y tipo de cambio.
  - Proyección de interés compuesto a 3, 6 y 12 meses desde cero.
  - Alerta temprana cuando conviene pasar de acumular colchón en FCI a diversificar 50/50 hacia activos dolarizados.

### Arquetipo B — Perfil Ordenamiento Sin Fricción (Primera Usuaria / QA)
- **Contexto:** Tiene múltiples gastos cotidianos y le cuesta administrar cuánto puede gastar sin desbalancear sus cuentas o quedarse sin ahorro a fin de mes.
- **Dolor:** Las apps de gastos le resultan tediosas; siente culpa al gastar o pierde noción de cuánto lleva gastado en la semana.
- **Qué valora de AhorroApp:**
  - Saber con un vistazo **"Hoy podés gastar hasta X sin culpa"** sin romper su ahorro.
  - Registro ultrarrápido (o ajuste semanal del saldo libre en lugar de cargar cada gasto).
  - Un espacio compartido (`SHARED`) para organizar metas en pareja (vacaciones, compras del hogar) manteniendo intacta la privacidad de las cuentas personales.

---

## 5. Casos de Uso Centrales (Flujo de Producto)

### Caso de Uso 1: Liquidación de Ingreso Variable y Regla 20/15/65
1. El usuario configura una fuente `HOURLY_POOL` (ej. grilla de horas del equipo, comisión de venta 1,5%, retención de reinversión 10%, tipo de cambio del día).
2. Al cerrar el mes e ingresar 37,5 horas, el sistema calcula el neto en mano (ARS y USD).
3. La regla activa **Etapa 1 (Construcción de Colchón)** propone la asignación:
   - **20% Gastos Fijos** (apartado para obligaciones del mes).
   - **15% Gustos / Presupuesto Libre** (alimenta el presupuesto semanal/diario sin culpa).
   - **65% Ahorro** (100% asignado al FCI Money Market hasta completar el objetivo de 4–6 meses de gastos).
4. Una vez que el saldo del FCI supera el umbral del colchón, la máquina de estados habilita la transición a **Etapa 2 (Diversificación)**: el bloque de ahorro del 65% pasa automáticamente a sugerir mitad FCI / mitad instrumentos dolarizados.

### Caso de Uso 2: Consolidación Patrimonial Multi-Plataforma
1. El usuario conecta su cuenta de **Binance** y **PPI** con API Keys de solo lectura (Nivel 1).
2. Registra su billetera/FCI con TNA declarada (Nivel 2), que devenga interés compuesto estimado diariamente hasta que el usuario concilia el saldo exacto con un toque.
3. Para **Mercado Pago** o **Cocos Capital** (sin API pública personal), sube una captura de pantalla o extracto CSV/PDF (Nivel 3 Smart Import), confirma los valores detectados y actualiza su foto patrimonial completa en ARS y USD.

---

## 6. KPIs y Métricas de Éxito

### Métricas de Validación PoC (Corto Plazo — Fases 2 a 4)
- **Uso real sostenido:** completar al menos 2 ciclos mensuales reales de ingreso/asignación y uso semanal en pareja.
- **Precisión financiera:** 0 discrepancias de redondeo entre los cálculos del dominio y las liquidaciones reales.
- **Aprobación en tiendas:** 100% de aprobación en Google Play Store y Apple App Store sin rechazos críticos de privacidad o seguridad.

### Métricas de Producto Comercial (Largo Plazo — Fase 5)
- **Retención W4 / M3:** porcentaje de usuarios que registran al menos 1 ingreso o conciliación de saldo al mes 3.
- **Time-to-First-Plan:** tiempo desde el registro hasta configurar la primera regla de ahorro (< 3 minutos).
- **Tasa de adopción de conectores:** porcentaje de usuarios con al menos 1 cuenta conectada vía API o Smart Import.
