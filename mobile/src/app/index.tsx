import { useCallback } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as v from 'valibot';
import { HealthResponseSchema, SUPPORTED_CURRENCIES, type HealthResponseDTO } from '@ahorroapp/shared';
import { apiRequest, getApiBaseUrl } from '../lib/apiClient';
import { useApi } from '../lib/useApi';

export default function HomeScreen() {
  const fetchHealth = useCallback(async (signal: AbortSignal): Promise<HealthResponseDTO> => {
    const raw = await apiRequest<unknown>('/api/health', { signal });
    return v.parse(HealthResponseSchema, raw);
  }, []);

  const { data, loading, error, refetch } = useApi(fetchHealth);

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="flex-grow px-6 py-8 justify-between"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <View className="gap-6">
          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
              Fase 1 · Walking Skeleton
            </Text>
            <Text className="text-3xl font-bold text-slate-900">AhorroApp</Text>
            <Text className="text-base text-slate-600">
              Copiloto de ahorro e inversion bimonetario (ARS / USD). Pagate a vos mismo primero.
            </Text>
          </View>

          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
            <Text className="text-sm font-semibold text-slate-800">Estado del Backend</Text>
            <Text className="text-xs text-slate-500">Endpoint: {getApiBaseUrl()}/api/health</Text>

            {loading && !data ? (
              <View className="flex-row items-center gap-3 py-2">
                <ActivityIndicator />
                <Text className="text-sm text-slate-600">Verificando conexion...</Text>
              </View>
            ) : error ? (
              <View className="rounded-xl bg-rose-50 p-3 border border-rose-200">
                <Text className="text-sm font-medium text-rose-800">Sin conexion con el servidor</Text>
                <Text className="text-xs text-rose-600 mt-1">{error}</Text>
              </View>
            ) : data ? (
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-slate-600">Estado general</Text>
                  <Text
                    className={`text-sm font-semibold ${
                      data.status === 'ok' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {data.status.toUpperCase()}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-slate-600">PostgreSQL Operacional</Text>
                  <Text className="text-sm font-medium text-slate-900">{data.db}</Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-slate-600">PostgreSQL Logs</Text>
                  <Text className="text-sm font-medium text-slate-900">{data.logsDb}</Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm text-slate-600">Version</Text>
                  <Text className="text-sm font-medium text-slate-900">{data.version}</Text>
                </View>
              </View>
            ) : null}

            <Pressable
              onPress={() => void refetch()}
              className="mt-2 items-center rounded-xl bg-slate-900 py-3 active:opacity-80"
            >
              <Text className="text-sm font-semibold text-white">Reintentar conexion</Text>
            </Pressable>
          </View>

          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-2">
            <Text className="text-sm font-semibold text-slate-800">Monedas soportadas (@ahorroapp/shared)</Text>
            <Text className="text-sm text-slate-600">{SUPPORTED_CURRENCIES.join(' · ')}</Text>
          </View>
        </View>

        <Text className="text-center text-xs text-slate-400 mt-8">
          Identidad multiplataforma lista · Expo Router + NativeWind v4
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
