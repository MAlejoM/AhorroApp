# 09 — Manual de Usuario Base (Guía Viva)

> Este documento es la base del manual de usuario final de **AhorroApp**. Se irá ampliando en cada fase con capturas reales de la app mobile y web para acompañar tanto a primeros testers (pareja/QA) como a futuros clientes o compradores del producto.

---

## 1. Primeros Pasos: Elegí tu Modo de Uso

Al registrarte en AhorroApp podés elegir cómo querés empezar (luego podés activar todas las herramientas cuando quieras):

1. **Ordenar mis gastos sin culpa (Modo Simple):**
   - Definís cuánto ganás por mes, tus gastos fijos obligatorios y cuánto querés separar de ahorro.
   - La app calcula tu **Presupuesto Libre** del mes, de la semana y de **hoy**.
   - No hace falta que anotes cada café: podés registrar gastos rápidos o simplemente ajustar cuánto te queda disponible una vez por semana.
2. **Copiloto de Ahorro e Inversión (Modo Completo):**
   - Configurás ingresos fijos o **variables por horas y dólar** (incluyendo comisiones y retenciones).
   - Definís un plan por **etapas** (primero armar tu colchón líquido en FCI, luego diversificar en USD).
   - Conectás Binance, PPI, cuentas con rendimiento automático (FCI) y resúmenes de Mercado Pago/Cocos.

---

## 2. Cómo Funciona la Regla "Pagate a Vos Mismo Primero"

Ejemplo práctico con la regla **20 / 15 / 65**:
1. **Cobrás tu ingreso** y lo confirmás en la app.
2. **Etapa 1 — Construcción de Colchón (Meses 1 a 4):**
   - **20%** se reserva para tus gastos fijos del mes.
   - **65%** va directo a tu **FCI Money Market** (liquidez inmediata T+0) hasta completar el equivalente a 4–6 meses de tus gastos reales.
   - **15%** queda en tu **Presupuesto Libre Sin Culpa** para salidas, delivery y gustos personales.
3. **Etapa 2 — Diversificación (cuando alcanzás tu meta de colchón):**
   - La app te avisa que tu reserva de emergencia está cubierta y sugiere dividir tu ahorro mensual (por ejemplo, **50% FCI en pesos / 50% instrumentos en dólares**) para proteger tu patrimonio frente al tipo de cambio.

---

## 3. Cómo Conectar Binance y PPI de Forma Segura (Solo Lectura)

> [!IMPORTANT]
> AhorroApp **nunca** puede operar, comprar, vender ni retirar fondos de tu cuenta. Si una API Key tiene permisos de trading o retiro, la app la rechazará automáticamente por tu seguridad.

### Conectar Binance (Nivel 1 — API Read-Only)
1. Ingresá a tu cuenta de Binance (web) -> **Gestión de API** -> **Crear API** (tipo *Generada por el sistema*).
2. Asignale un nombre identificatorio (ej. `AhorroApp-Lectura`).
3. En la sección **Restricciones de API**, dejá marcada **únicamente** la casilla:
   - `[x] Habilitar lectura` (*Enable Reading*)
4. Verificá que queden **DESMARCADAS** todas las demás opciones (*Habilitar Spot & Margin Trading*, *Habilitar Retiros*, *Habilitar Futuros*, *Transferencias*).
5. Copiá la `API Key` y el `Secret Key` y pegalos en AhorroApp -> *Cuentas -> Conectar Binance*.

### Conectar PPI — Portfolio Personal Inversiones (Nivel 1 — API Read-Only)
1. Solicitá o habilitá tus credenciales de API desde tu panel de cliente de PPI.
2. Verificá que la clave corresponda a consulta/lectura de tenencias (sin permisos de envío de órdenes).
3. Ingresá las credenciales en AhorroApp -> *Cuentas -> Conectar PPI* para sincronizar tus CEDEARs, bonos, ONs y liquidez.

---

## 4. Cómo Seguir tu FCI, Mercado Pago y Cocos Capital

- **Cuentas con Rendimiento Automático (Nivel 2 — FCI / Billeteras remuneradas):**
  1. Creá una cuenta manual (ej. *FCI Banco / Mercado Pago*) e indicá la **TNA estimada** (ej. `26%`).
  2. AhorroApp calculará la capitalización diaria estimada automáticamente.
  3. Cuando abras tu billetera real, tocá **"Conciliar saldo"** y escribí el monto exacto para ajustar cualquier centavo de diferencia por fines de semana o cambios de tasa.
- **Smart Import (Nivel 3 — Captura, PDF o CSV para Mercado Pago / Cocos / Bancos):**
  1. Tocá **"Importar resumen / captura"**.
  2. Subí una captura de pantalla de tu tenencia o un extracto CSV/PDF.
  3. Revisá los montos detectados en la pantalla de borrador, corregí si hace falta y confirmá para actualizar tu patrimonio.

---

## 5. Espacio Compartido en Pareja (`Workspace SHARED`)

1. Cada persona mantiene su **Espacio Personal** 100% privado por defecto.
2. Si querés compartir metas de ahorro (ej. viaje, hogar) o un presupuesto conjunto:
   - Entrá a *Espacios -> Crear Espacio Compartido*.
   - Enviá la invitación por email o enlace seguro (válido por 72 horas).
   - Solo las cuentas o metas que asignes explícitamente a ese espacio serán visibles para tu pareja.

---

## 6. Seguridad, Biometría y Eliminación de Cuenta

- **Bloqueo biométrico:** podés activar Face ID / Huella desde *Perfil -> Seguridad* para proteger la apertura de la app.
- **Eliminar cuenta:** desde *Perfil -> Seguridad -> Eliminar mi cuenta* podés solicitar el borrado definitivo e inmediato de tus credenciales conectadas, archivos importados y datos personales.
