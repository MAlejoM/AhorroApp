# 09 — Manual de Usuario Base (Guía Viva)

> Este documento es la base del manual de usuario final de **AhorroApp**. Se irá ampliando en cada fase con capturas reales de la app mobile y web para acompañar tanto a primeros testers (pareja/QA) como a futuros clientes o compradores del producto.

---

## 1. Primeros Pasos: Elegí tu Modo de Uso

Al registrarte en AhorroApp podés verificar tu correo electrónico (mediante el token/código enviado por email o reenviable desde *Perfil*) y elegir cómo querés empezar (luego podés activar todas las herramientas cuando quieras):

1. **Ordenar mis gastos sin culpa (Modo Simple):**
   - Definís cuánto ganás por mes, tus gastos fijos obligatorios y cuánto querés separar de ahorro.
   - La app calcula tu **Presupuesto Libre** del mes, de la semana y de **hoy** (reiniciándose en `0` cada mes según horario de Argentina).
   - No hace falta que anotes cada café: podés registrar gastos rápidos o simplemente ajustar cuánto te queda disponible una vez por semana.
2. **Copiloto de Ahorro e Inversión (Modo Completo):**
   - Configurás ingresos fijos o **variables por horas y dólar** (definidos libremente por proyectos, tarifas USD/h, comisiones y retenciones sin valores fijos obligatorios).
   - Definís un plan por **etapas** (`Onboarding`, `Colchón de Emergencia`, `Diversificación`, `Crecimiento`); el Copiloto sugiere cuándo estás listo para avanzar y vos confirmás el cambio de etapa con un toque.
   - Administrás tus cuentas reales (`ARS`, `USD`, `USDT` con TNA y `BTC`/`ETH` valuados en tiempo real) con movimientos manuales, transferencias entre cuentas y conciliación exacta. En **Fase 3** se sumará la conexión automática con Binance, PPI y Smart Import.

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

## 3. Cómo Conectar Binance y PPI de Forma Segura (Solo Lectura — Fase 3)

> [!IMPORTANT]
> AhorroApp **nunca** puede operar, comprar, vender ni retirar fondos de tu cuenta. Si una API Key tiene permisos de trading o retiro, la app la rechazará automáticamente por tu seguridad. *(Integración en vivo planificada para Fase 3; mientras tanto podés llevar tus saldos `USDT`, `BTC`, `ETH`, `USD` y `ARS` desde la pestaña Cuentas).*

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

## 4. Cómo Seguir tus Cuentas Reales, FCI, Crypto y Transferencias

- **Cuentas Reales y Saldos Editables (`ARS`, `USD`, `USDT`, `BTC`, `ETH`):**
  1. Desde la pestaña **Cuentas -> + Nueva cuenta**, elegí institución, moneda, visibilidad (`Privada` o `Compartida en espacio`), si forma parte de tu colchón líquido y, para cuentas remuneradas (`ARS` / `USDT`), la **TNA estimada** (ej. `26%` o `6%`).
  2. Podés **editar** nombre, visibilidad, TNA o institución en cualquier momento, **archivar** cuentas en desuso o **transferir** fondos entre cuentas del mismo workspace registrando cada movimiento en el historial.
  3. Podés sumar o restar movimientos manuales (`+ / -`) o tocar **"Conciliar saldo"** para fijar el saldo exacto cuando cambie la tasa o al revisar tu billetera.
  4. Las cuentas en `BTC` y `ETH` muestran su valuación actualizada en `USD` y en `ARS` según la cotización canónica del espacio.
- **Smart Import (Nivel 3 — Planificado para Fase 3):**
  1. Permitirá subir capturas de pantalla, PDF o CSV de Mercado Pago, Cocos o bancos con revisión en borrador antes de confirmar cualquier cambio de saldo.

---

## 5. Espacio Compartido en Pareja (`Workspace SHARED`)

1. Cada persona mantiene su **Espacio Personal** 100% privado por defecto y puede alternar entre espacios desde el selector superior en todas las pantallas principales.
2. Si querés compartir metas de ahorro (ej. viaje, hogar) o un presupuesto conjunto:
   - Entrá a *Perfil -> Espacios -> Crear Espacio Compartido*.
   - Enviá la invitación por email desde el espacio `SHARED` (código criptográfico válido por 72 horas, revocable por el `OWNER`).
   - En un espacio compartido, las cuentas marcadas como **Privada** nunca aparecen en los totales ni en el Copiloto de tu pareja: solo se consolidan las cuentas marcadas como **Compartida en espacio**.
   - Solo quien tiene rol `OWNER` puede cambiar el nombre, moneda, cotización canónica (`OFICIAL`, `MEP`, `CCL`, `CRYPTO`), plan de ahorro o invitaciones del espacio.

---

## 6. Seguridad, Verificación, Biometría y Eliminación de Cuenta

- **Verificación y contraseña:** desde *Perfil -> Seguridad* podés verificar tu correo electrónico, cambiar tu contraseña actual o recuperarla desde el login (*Olvidé mi contraseña*).
- **Sesión segura en Web y Móvil:** en iOS y Android tus credenciales locales se guardan en hardware seguro (`SecureStore`); en Web la sesión se renueva de forma transparente con cookies protegidas (`HttpOnly`) sin almacenar refresh tokens en `localStorage`.
- **Bloqueo biométrico:** podés activar Face ID / Huella desde *Perfil -> Seguridad* para proteger la apertura de la app y su regreso desde segundo plano.
- **Eliminar cuenta:** desde *Perfil -> Seguridad -> Eliminar mi cuenta* (con confirmación explícita y opción *Cancelar*) podés borrar tu cuenta y datos personales de inmediato conservando intactas las cuentas compartidas activas de tu pareja.
