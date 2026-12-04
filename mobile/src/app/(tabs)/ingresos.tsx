import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { IncomeEventDTO, IncomeSourceDTO } from '@ahorroapp/shared';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, ApiClientError } from '../../lib/apiClient';
import { useApi } from '../../lib/useApi';

export default function IncomesTab() {
  const { activeWorkspace } = useAuth();
  const [sourceName, setSourceName] = useState('Pool Geiko');
  const [hoursWorked, setHoursWorked] = useState('37.5');
  const [fxOverride, setFxOverride] = useState('1618');
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(
    async (signal: AbortSignal) => {
      if (!activeWorkspace) return null;
      const [sourcesRes, eventsRes] = await Promise.all([
        apiRequest<{ sources: IncomeSourceDTO[] }>(
          `/api/workspaces/${activeWorkspace.id}/income-sources`,
          { signal },
        ),
        apiRequest<{ incomes: IncomeEventDTO[] }>(
          `/api/workspaces/${activeWorkspace.id}/incomes`,
          { signal },
        ),
      ]);
      return { sources: sourcesRes.sources, incomes: eventsRes.incomes };
    },
    [activeWorkspace],
  );

  const { data, loading, refetch } = useApi(fetchData);

  const handleCreateDefaultPool = async () => {
    if (!activeWorkspace) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ source: IncomeSourceDTO }>(
        `/api/workspaces/${activeWorkspace.id}/income-sources`,
        {
          method: 'POST',
          body: {
            name: sourceName.trim() || 'Pool USD',
            kind: 'HOURLY_POOL',
            currency: 'USD',
            salesCommissionPct: '1.5',
            companyReinvestmentPct: '10',
            expectedMinHours: '35',
            expectedMaxHours: '40',
            projects: [
              { name: 'Proyecto 17', hourlyRateUsd: '17', fixedTeamHours: '33' },
              { name: 'Proyecto 18', hourlyRateUsd: '18', fixedTeamHours: '40' },
              { name: 'Proyecto 20', hourlyRateUsd: '20', fixedTeamHours: '20' },
              { name: 'Proyecto 25', hourlyRateUsd: '25', fixedTeamHours: '40' },
            ],
          },
        },
      );
      setSelectedSourceId(res.source.id);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear la fuente');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordIncome = async () => {
    const sourceId = selectedSourceId ?? data?.sources[0]?.id;
    if (!activeWorkspace || !sourceId) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/incomes`, {
        method: 'POST',
        body: {
          incomeSourceId: sourceId,
          hoursWorked: hoursWorked.trim(),
          fxRateOverride: fxOverride.trim() || undefined,
          fxRateType: 'OFICIAL',
        },
      });
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo registrar el cobro');
    } finally {
      setBusy(false);
    }
  };

  const activeSource = data?.sources.find((s) => s.id === selectedSourceId) ?? data?.sources[0];

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <Text className="text-2xl font-bold text-slate-900">Ingresos y Asignacion</Text>

        {error ? (
          <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
            <Text className="text-xs text-rose-700">{error}</Text>
          </View>
        ) : null}

        {!activeSource ? (
          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
            <Text className="text-sm font-semibold text-slate-800">
              Configurar fuente HOURLY_POOL (133h base · 1.5% com · 10% empresa)
            </Text>
            <TextInput
              value={sourceName}
              onChangeText={setSourceName}
              placeholder="Nombre de la fuente"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <Pressable
              disabled={busy}
              onPress={() => void handleCreateDefaultPool()}
              className="items-center rounded-xl bg-slate-900 py-3"
            >
              <Text className="text-sm font-semibold text-white">Crear plantilla pool USD</Text>
            </Pressable>
          </View>
        ) : (
          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
            <Text className="text-sm font-semibold text-slate-800">
              Registrar cobro · {activeSource.name}
            </Text>
            <View className="flex-row gap-2">
              <View className="flex-1 gap-1">
                <Text className="text-xs text-slate-600">Horas trabajadas</Text>
                <TextInput
                  value={hoursWorked}
                  onChangeText={setHoursWorked}
                  keyboardType="numeric"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </View>
              <View className="flex-1 gap-1">
                <Text className="text-xs text-slate-600">Dolar de cierre (ARS)</Text>
                <TextInput
                  value={fxOverride}
                  onChangeText={setFxOverride}
                  keyboardType="numeric"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </View>
            </View>
            <Pressable
              disabled={busy}
              onPress={() => void handleRecordIncome()}
              className="items-center rounded-xl bg-emerald-700 py-3.5"
            >
              <Text className="text-sm font-semibold text-white">
                {busy ? 'Calculando...' : 'Liquidar y ejecutar regla'}
              </Text>
            </Pressable>
          </View>
        )}

        {data && data.incomes.length > 0 ? (
          <View className="gap-3">
            <Text className="text-sm font-semibold text-slate-800">Historial de cobros</Text>
            {data.incomes.map((ev) => (
              <View key={ev.id} className="rounded-2xl border border-slate-200 bg-white p-4 gap-2">
                <View className="flex-row justify-between">
                  <Text className="text-sm font-bold text-slate-900">{ev.incomeSourceName}</Text>
                  <Text className="text-sm font-bold text-emerald-700">
                    ARS {ev.netArsEquivalent}
                  </Text>
                </View>
                <Text className="text-xs text-slate-600">
                  Neto {ev.currency} {ev.netAmount} · FX {ev.fxRateUsed}
                  {ev.companyReinvestmentUsd ? ` · Reinversion USD ${ev.companyReinvestmentUsd}` : ''}
                </Text>
                <View className="flex-row justify-between pt-2 border-t border-slate-100">
                  <Text className="text-xs text-slate-500">Fijos: {ev.allocation.fixedAmount}</Text>
                  <Text className="text-xs text-slate-500">Libre: {ev.allocation.freeSpendingAmount}</Text>
                  <Text className="text-xs font-semibold text-emerald-700">
                    Ahorro: {ev.allocation.savingsAmount}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
