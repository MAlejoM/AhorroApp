import type { ConfigContext, ExpoConfig } from 'expo/config';

type AppEnvironment = 'development' | 'preview' | 'production';

function getAppEnvironment(): AppEnvironment {
  const raw = process.env.EXPO_PUBLIC_APP_ENV;
  if (raw === 'preview' || raw === 'production') {
    return raw;
  }
  return 'development';
}

const ENV_META: Record<
  AppEnvironment,
  { name: string; bundleId: string; scheme: string }
> = {
  development: {
    name: 'AhorroApp (Dev)',
    bundleId: 'app.ahorro.mobile.dev',
    scheme: 'ahorroapp-dev',
  },
  preview: {
    name: 'AhorroApp (QA)',
    bundleId: 'app.ahorro.mobile.tst',
    scheme: 'ahorroapp-tst',
  },
  production: {
    name: 'AhorroApp',
    bundleId: 'app.ahorro.mobile',
    scheme: 'ahorroapp',
  },
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = getAppEnvironment();
  const meta = ENV_META[env];

  return {
    ...config,
    name: meta.name,
    slug: 'ahorroapp',
    version: '0.1.0',
    orientation: 'portrait',
    scheme: meta.scheme,
    userInterfaceStyle: 'automatic',
    ios: {
      supportsTablet: false,
      bundleIdentifier: meta.bundleId,
      infoPlist: {
        NSFaceIDUsageDescription:
          'Usamos Face ID para proteger el acceso a tu informacion financiera personal.',
      },
    },
    android: {
      package: meta.bundleId,
    },
    web: {
      bundler: 'metro',
      output: 'static',
    },
    plugins: ['expo-router', 'expo-secure-store', 'expo-local-authentication'],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      appEnv: env,
      eas: {
        projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? '',
      },
    },
  };
};
