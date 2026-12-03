# ADR-001: Stack Monorepo TypeScript (`core`, `back`) + Expo (iOS, Android, Web)

- **Estado:** Aceptada
- **Fecha:** 2026-12-03
- **Contexto:** AhorroApp requiere compilar de manera nativa para iOS y Android (objetivo PoC de publicación en Apple App Store y Google Play Store) y también abrirse desde navegador Web, aprovechando la velocidad de desarrollo del equipo con TypeScript, Express, Prisma, Valibot y arquitectura Hexagonal/DDD.

## Decisión
Adoptar un **monorepo `pnpm`** compuesto por:
1. **`core/` + `back/`**: Reutilizando el patrón probado del equipo (Node.js 20+, Express 4, Prisma 5, Valibot, arquitectura Hexagonal/DDD con `Entity<T>` y puertos/adaptadores).
2. **`mobile/` con Expo (React Native + Expo Router + React Native Web + NativeWind)**: Un único frontend para **iOS, Android y Web**, usando `expo-secure-store` + `expo-local-authentication` en nativo y compilación/entrega en la nube con **EAS Build / EAS Submit**.

## Alternativas Consideradas
1. **Expo (solo mobile) + Next.js separado (para Web):** Mayor costo de mantenimiento al duplicar componentes, validaciones de UI y formularios entre dos proyectos frontend en la etapa MVP.
2. **Backendless (Supabase / Firebase):** Acelera los primeros días pero acopla el dominio financiero (`Money`, máquinas de estado, encriptación AES-256-GCM de API Keys, conectores PPI/Binance) a reglas propietarias difíciles de testear con DDD puro y portar fuera del proveedor.

## Consecuencias
- **Positivas:** Velocidad máxima en backend por familiaridad con el stack; un solo código de UI para las 3 plataformas; dominio financiero 100% testeable en Vitest sin dependencias externas.
- **Negativas / Mitigación:** `pnpm` + Metro bundler (Expo) requiere configuración explícita de workspace (`metro.config.js` / `node-linker` si es necesario), lo cual se validará desde el día 1 de la Fase 1.
