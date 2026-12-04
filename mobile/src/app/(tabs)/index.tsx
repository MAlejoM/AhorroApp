import { useCallback } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CopilotSummaryDTO } from '@ahorroapp/shared';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/apiClient';
import { useApi } from '../../lib/useApi';

const STAGE_LABELS: Record<CopilotSummaryDTO['stage'], string> = {
  ONBOARDING: 'Configuracion inicial',
  BUILDING_EMERGENCY_FUND: 'Etapa 1 · Colchon de liquidez',
  DIVERSIFYING: 'Etapa 2 · Diversificacion ARS / USD',
  WEALTH_GROWTH: 'Etapa 3 · Crecimiento patrimonial',
};

export default function CopilotTab() {
  const { workspaces, activeWorkspace, selectWorkspace } = useAuth();

  const fetchSummary = useCallback(
    async (signal: AbortSignal) => {
      if (!activeWorkspace) return null;
      return apiRequest<CopilotSummaryDTO>(`/api/workspaces/${activeWorkspace.id}/copilot`, {
        signal,
      });
    },
    [activeWorkspace],
  );

  const { data, loading, error, refetch } = useApi(fetchSummary);

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <View className="gap-2">
          <Text className="text-2xl font-bold text-slate-900">Copiloto de Ahorro</Text>
          {workspaces.length > 1 ? (
            <View className="flex-row flex-wrap gap-2">
              {workspaces.map((ws) => {
                const active = ws.id === activeWorkspace?.id;
                return (
                  <Pressable
                    key={ws.id}
                    onPress={() => selectWorkspace(ws.id)}
                    className={`rounded-full px-3.5 py-1.5 border ${
                      active ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-700'}`}>
                      {ws.name} ({ws.type === 'SHARED' ? 'Pareja' : 'Personal'})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {loading && !data ? (
          <View className="py-8 items-center">
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <Text className="text-sm text-rose-800">{error}</Text>
          </View>
        ) : data ? (
          <>
            <View className="rounded-2xl bg-slate-900 p-5 gap-3">
              <Text className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                {STAGE_LABELS[data.stage]}
              </Text>
              <View>
                <Text className="text-xs text-slate-300">Patrimonio Total Estimado</Text>
                <Text className="text-3xl font-bold text-white mt-0.5">
                  ARS {data.totalPortfolioArs}
                </Text>
                <Text className="text-sm text-slate-300 mt-1">
                  Equivalente USD {data.totalPortfolioUsd} · MEP ARS {data.referenceFxMep}
                </Text>
              </View>
            </View>

            <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-semibold text-slate-800">Colchon de Liquidez</Text>
                <Text className="text-sm font-bold text-emerald-700">
                  {data.emergencyProgressPct}%
                </Text>
              </View>
              <View className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <View
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${Math.min(100, Number.parseFloat(data.emergencyProgressPct) || 0)}%` }}
                />
              </View>
              <Text className="text-xs text-slate-600">
                Liquido actual: ARS {data.liquidEmergencyArs} / Meta: ARS {data.targetEmergencyArs}
              </Text>
            </View>

            <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-1">
              <Text className="text-sm font-semibold text-slate-800">
                Fondo Reinvertido Empresa (Acumulado)
              </Text>
              <Text className="text-xl font-bold text-slate-900">
                USD {data.companyReinvestmentTotalUsd}
              </Text>
              <Text className="text-xs text-slate-500">
                Equivalente ARS {data.companyReinvestmentTotalArs} separado de tu billetera personal
              </Text>
            </View>

            {data.alerts.length > 0 ? (
              <View className="gap-2">
                {data.alerts.map((alert) => (
                  <View
                    key={alert.id}
                    className={`rounded-2xl border p-4 ${
                      alert.severity === 'WARNING'
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    <Text className="text-sm font-bold text-slate-900">{alert.title}</Text>
                    <Text className="text-xs text-slate-700 mt-1">{alert.message}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
