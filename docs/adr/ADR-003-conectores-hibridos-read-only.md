# ADR-003: Conectores Híbridos en 3 Niveles y Política Estricta Anti-Scraping

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Contexto:** El mercado argentino/LatAm carece de un marco Open Banking unificado. Mientras plataformas como Binance y PPI ofrecen APIs oficiales para clientes, otras muy utilizadas (Mercado Pago personal, Cocos Capital, bancos tradicionales) no ofrecen APIs públicas de lectura de saldo personal para apps de terceros.

## Decisión
Implementar una estrategia híbrida detrás de puertos del dominio en **3 niveles**, prohibiendo explícitamente el scraping o la captura de contraseñas bancarias:
1. **Nivel 1 — API Oficial Read-Only:** Adaptadores iniciales para **Binance** y **PPI**, validando obligatoriamente en el handshake que la clave **no** tenga permisos de trading o retiro, y cifrándola con **AES-256-GCM**.
2. **Nivel 2 — Rendimiento Automático:** Cuentas manuales con `YieldProfile` (TNA y capitalización diaria en dominio) y conciliación de saldo real en un toque (pensado para FCI Money Market).
3. **Nivel 3 — Smart Import Asistido:** Carga de captura de pantalla, resumen PDF o CSV procesada por `IImportParser`, siempre sujeta a revisión y confirmación humana (`PendingReview -> Confirmed`) antes de modificar saldos.

## Alternativas Consideradas
1. **Scraping con Puppeteer/Playwright o captura de credenciales:** Descartada por fragilidad ante cambios de UI/2FA, violación de Términos de Servicio de bancos/brokers, alto riesgo legal/seguridad y alto riesgo de rechazo en Google Play Store y Apple App Store.
2. **Solo carga 100% manual:** Descartada porque elimina el diferencial de automatización y consolidación patrimonial frente a una planilla de cálculo.

## Consecuencias
- **Positivas:** Cumplimiento total con las políticas de Google Play y Apple App Store; cobertura práctica de prácticamente el 100% de las cuentas que usa el público objetivo local sin riesgo de bloqueo de cuentas.
- **Negativas / Mitigación:** Mercado Pago y Cocos requieren un paso manual ligero (subir captura/extracto o conciliar en 1 toque), mitigado haciendo el flujo de Smart Import extremadamente rápido (< 15 segundos).
