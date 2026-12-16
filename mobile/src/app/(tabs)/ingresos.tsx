import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FxRateDTO, IncomeEventDTO, IncomeSourceDTO } from '@ahorroapp/shared';
import { WorkspaceBar } from '../../components/WorkspaceBar';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError, apiRequest } from '../../lib/apiClient';
import { normalizeDecimalInput } from '../../lib/format';
import { useApi } from '../../lib/useApi';

interface EditableProject {
  name: string;
  hourlyRateUsd: string;
  fixedTeamHours: string;
}

export default function IncomesTab() {
  const { activeWorkspace } = useAuth();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [sourceKind, setSourceKind] = useState<'FIXED' | 'HOURLY_POOL'>('FIXED');
  const [sourceName, setSourceName] = useState('');
  const [sourceCurrency, setSourceCurrency] = useState<'ARS' | 'USD'>('ARS');
  const [fixedAmount, setFixedAmount] = useState('');
  const [commissionPct, setCommissionPct] = useState('0');
  const [reinvestmentPct, setReinvestmentPct] = useState('0');
  const [projects, setProjects] = useState<EditableProject[]>([
    { name: 'Proyecto A', hourlyRateUsd: '20', fixedTeamHours: '40' },
  ]);

  const [hoursWorked, setHoursWorked] = useState('');
  const [grossOverride, setGrossOverride] = useState('');
  const [fxOverride, setFxOverride] = useState('');
  const [fxRateType, setFxRateType] = useState<'OFICIAL' | 'MEP' | 'CCL' | 'CRYPTO'>('OFICIAL');
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSourceId(null);
    setShowCreateForm(false);
  }, [activeWorkspace?.id]);

  const fetchData = useCallback(
    async (signal: AbortSignal) => {
      if (!activeWorkspace) return null;
      const [sourcesRes, eventsRes, fxRes] = await Promise.all([
        apiRequest<{ sources: IncomeSourceDTO[] }>(
          `/api/workspaces/${activeWorkspace.id}/income-sources`,
          { signal },
        ),
        apiRequest<{ incomes: IncomeEventDTO[] }>(
          `/api/workspaces/${activeWorkspace.id}/incomes`,
          { signal },
        ),
        apiRequest<{ rates: FxRateDTO[] }>('/api/fx/latest', { signal }),
      ]);
      return { sources: sourcesRes.sources, incomes: eventsRes.incomes, rates: fxRes.rates };
    },
    [activeWorkspace],
  );

  const { data, loading, error: loadError, refetch } = useApi(fetchData);

  const liveRateForType =
    data?.rates.find((r) => r.rateType === fxRateType)?.sellRate ??
    data?.rates[0]?.sellRate ??
    '';

  const handleAddProjectRow = () => {
    setProjects((prev) => [...prev, { name: `Proyecto ${prev.length + 1}`, hourlyRateUsd: '20', fixedTeamHours: '20' }]);
  };

  const handleUpdateProject = (idx: number, patch: Partial<EditableProject>) => {
    setProjects((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleRemoveProject = (idx: number) => {
    setProjects((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateSource = async () => {
    if (!activeWorkspace || !sourceName.trim()) {
      setError('Ingresa un nombre para la fuente de ingreso');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body =
        sourceKind === 'FIXED'
          ? {
              name: sourceName.trim(),
              kind: 'FIXED' as const,
              currency: sourceCurrency,
              fixedAmount: normalizeDecimalInput(fixedAmount),
            }
          : {
              name: sourceName.trim(),
              kind: 'HOURLY_POOL' as const,
              currency: 'USD' as const,
              salesCommissionPct: normalizeDecimalInput(commissionPct) || '0',
              companyReinvestmentPct: normalizeDecimalInput(reinvestmentPct) || '0',
              projects: projects.map((p) => ({
                name: p.name.trim(),
                hourlyRateUsd: normalizeDecimalInput(p.hourlyRateUsd),
                fixedTeamHours: normalizeDecimalInput(p.fixedTeamHours),
              })),
            };

      const res = await apiRequest<{ source: IncomeSourceDTO }>(
        `/api/workspaces/${activeWorkspace.id}/income-sources`,
        { method: 'POST', body },
      );
      setSelectedSourceId(res.source.id);
      setSourceName('');
      setFixedAmount('');
      setShowCreateForm(false);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear la fuente');
    } finally {
      setBusy(false);
    }
  };

  const activeSource = data?.sources.find((s) => s.id === selectedSourceId) ?? data?.sources[0];

  const handleRecordIncome = async () => {
    if (!activeWorkspace || !activeSource) return;
    setBusy(true);
    setError(null);
    try {
      const normFx = normalizeDecimalInput(fxOverride);
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/incomes`, {
        method: 'POST',
        body: {
          incomeSourceId: activeSource.id,
          ...(activeSource.kind === 'HOURLY_POOL'
            ? { hoursWorked: normalizeDecimalInput(hoursWorked) }
            : {
                ...(grossOverride.trim()
                  ? { grossAmountOverride: normalizeDecimalInput(grossOverride) }
                  : {}),
              }),
          ...(normFx ? { fxRateOverride: normFx, fxRateType: 'MANUAL' } : { fxRateType }),
        },
      });
      setHoursWorked('');
      setGrossOverride('');
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo registrar el cobro');
    } finally {
      setBusy(false);
    }
  };

  const sources = data?.sources ?? [];

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <WorkspaceBar title="Ingresos y Asignacion" />

        {error || loadError ? (
          <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
            <Text className="text-xs text-rose-700">{error ?? loadError}</Text>
          </View>
        ) : null}

        {loading && !data ? <ActivityIndicator /> : null}

        {sources.length > 0 ? (
          <View className="flex-row flex-wrap items-center gap-2">
            {sources.map((src) => (
              <Pressable
                key={src.id}
                onPress={() => setSelectedSourceId(src.id)}
                className={`rounded-full px-3.5 py-1.5 border ${
                  activeSource?.id === src.id
                    ? 'bg-slate-900 border-slate-900'
                    : 'bg-white border-slate-300'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    activeSource?.id === src.id ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {src.name} ({src.kind === 'HOURLY_POOL' ? 'Pool' : 'Fijo'})
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setShowCreateForm((v) => !v)}
              className="rounded-full px-3.5 py-1.5 border border-emerald-700 bg-emerald-50"
            >
              <Text className="text-xs font-semibold text-emerald-800">
                {showCreateForm ? 'Cerrar' : '+ Nueva fuente'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {!activeSource || showCreateForm ? (
          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
            <Text className="text-sm font-semibold text-slate-800">Nueva fuente de ingreso</Text>
            <View className="flex-row gap-2">
              {(['FIXED', 'HOURLY_POOL'] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setSourceKind(k)}
                  className={`flex-1 items-center rounded-xl py-2 border ${
                    sourceKind === k ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                  }`}
                >
                  <Text className={`text-xs font-semibold ${sourceKind === k ? 'text-white' : 'text-slate-700'}`}>
                    {k === 'FIXED' ? 'Ingreso Fijo' : 'Pool Horario USD'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={sourceName}
              onChangeText={setSourceName}
              placeholder="Nombre (ej. Sueldo / Freelance)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />

            {sourceKind === 'FIXED' ? (
              <View className="flex-row gap-2">
                <TextInput
                  value={fixedAmount}
                  onChangeText={setFixedAmount}
                  keyboardType="numeric"
                  placeholder="Monto neto mensual"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
                {(['ARS', 'USD'] as const).map((curr) => (
                  <Pressable
                    key={curr}
                    onPress={() => setSourceCurrency(curr)}
                    className={`rounded-xl px-4 justify-center border ${
                      sourceCurrency === curr
                        ? 'bg-emerald-700 border-emerald-700'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        sourceCurrency === curr ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      {curr}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View className="gap-2">
                <View className="flex-row gap-2">
                  <TextInput
                    value={commissionPct}
                    onChangeText={setCommissionPct}
                    keyboardType="numeric"
                    placeholder="% Comision"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                  <TextInput
                    value={reinvestmentPct}
                    onChangeText={setReinvestmentPct}
                    keyboardType="numeric"
                    placeholder="% Reinversion"
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </View>

                {projects.map((p, idx) => (
                  <View key={idx} className="flex-row gap-1.5 items-center">
                    <TextInput
                      value={p.name}
                      onChangeText={(txt) => handleUpdateProject(idx, { name: txt })}
                      placeholder="Proyecto"
                      className="flex-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <TextInput
                      value={p.hourlyRateUsd}
                      onChangeText={(txt) => handleUpdateProject(idx, { hourlyRateUsd: txt })}
                      keyboardType="numeric"
                      placeholder="USD/h"
                      className="w-16 rounded-xl border border-slate-300 px-2 py-1.5 text-xs text-slate-900"
                    />
                    <TextInput
                      value={p.fixedTeamHours}
                      onChangeText={(txt) => handleUpdateProject(idx, { fixedTeamHours: txt })}
                      keyboardType="numeric"
                      placeholder="Hs"
                      className="w-16 rounded-xl border border-slate-300 px-2 py-1.5 text-xs text-slate-900"
                    />
                    {projects.length > 1 ? (
                      <Pressable onPress={() => handleRemoveProject(idx)} className="px-2 py-1">
                        <Text className="text-xs font-bold text-rose-700">X</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ))}

                <Pressable onPress={handleAddProjectRow} className="self-start py-1">
                  <Text className="text-xs font-semibold text-emerald-700">+ Agregar proyecto</Text>
                </Pressable>
              </View>
            )}

            <Pressable
              disabled={busy}
              onPress={() => void handleCreateSource()}
              className="items-center rounded-xl bg-slate-900 py-3"
            >
              <Text className="text-sm font-semibold text-white">Guardar fuente</Text>
            </Pressable>
          </View>
        ) : null}

        {activeSource ? (
          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
            <Text className="text-sm font-semibold text-slate-800">
              Registrar cobro · {activeSource.name}
            </Text>

            <View className="flex-row gap-2">
              {activeSource.kind === 'HOURLY_POOL' ? (
                <View className="flex-1 gap-1">
                  <Text className="text-xs text-slate-600">Horas trabajadas</Text>
                  <TextInput
                    value={hoursWorked}
                    onChangeText={setHoursWorked}
                    keyboardType="numeric"
                    placeholder="Ej. 37.5"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </View>
              ) : (
                <View className="flex-1 gap-1">
                  <Text className="text-xs text-slate-600">
                    Monto ({activeSource.currency}, def {activeSource.fixedAmount})
                  </Text>
                  <TextInput
                    value={grossOverride}
                    onChangeText={setGrossOverride}
                    keyboardType="numeric"
                    placeholder={activeSource.fixedAmount ?? 'Monto'}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </View>
              )}

              <View className="flex-1 gap-1">
                <Text className="text-xs text-slate-600">
                  FX {fxRateType} ({liveRateForType ? `live ${liveRateForType}` : 'auto'})
                </Text>
                <TextInput
                  value={fxOverride}
                  onChangeText={setFxOverride}
                  keyboardType="numeric"
                  placeholder={liveRateForType || 'Automatico'}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </View>
            </View>

            <View className="flex-row gap-2">
              {(['OFICIAL', 'MEP', 'CCL', 'CRYPTO'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setFxRateType(t)}
                  className={`flex-1 items-center rounded-xl py-1.5 border ${
                    fxRateType === t ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                  }`}
                >
                  <Text className={`text-[11px] font-semibold ${fxRateType === t ? 'text-white' : 'text-slate-700'}`}>
                    {t}
                  </Text>
                </Pressable>
              ))}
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
        ) : null}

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
                  <Text className="text-xs text-slate-500">
                    Fijos: {ev.allocation.currency} {ev.allocation.fixedAmount}
                  </Text>
                  <Text className="text-xs text-slate-500">
                    Libre: {ev.allocation.currency} {ev.allocation.freeSpendingAmount}
                  </Text>
                  <Text className="text-xs font-semibold text-emerald-700">
                    Ahorro: {ev.allocation.currency} {ev.allocation.savingsAmount}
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
