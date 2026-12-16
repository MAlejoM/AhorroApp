import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CopilotSummaryDTO, SavingsPlanDTO } from '@ahorroapp/shared';
import { WorkspaceBar } from '../../components/WorkspaceBar';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError, apiRequest } from '../../lib/apiClient';
import { normalizeDecimalInput } from '../../lib/format';
import { useApi } from '../../lib/useApi';

const STAGE_LABELS: Record<CopilotSummaryDTO['stage'], string> = {
  ONBOARDING: 'Configuracion inicial',
  BUILDING_EMERGENCY_FUND: 'Etapa 1 · Colchon de liquidez',
  DIVERSIFYING: 'Etapa 2 · Diversificacion ARS / USD',
  WEALTH_GROWTH: 'Etapa 3 · Crecimiento patrimonial',
};

const FX_OPTIONS: Array<'MEP' | 'OFICIAL' | 'CCL' | 'CRYPTO'> = ['MEP', 'OFICIAL', 'CCL', 'CRYPTO'];

export default function CopilotTab() {
  const { activeWorkspace, refreshProfile } = useAuth();
  const [showPlanEditor, setShowPlanEditor] = useState(false);
  const [fixedExp, setFixedExp] = useState('');
  const [months, setMonths] = useState('6');
  const [planCurr, setPlanCurr] = useState<'ARS' | 'USD'>('ARS');
  const [fixedPct, setFixedPct] = useState('20');
  const [freePct, setFreePct] = useState('15');
  const [savingsPct, setSavingsPct] = useState('65');
  const [emergSharePct, setEmergSharePct] = useState('100');
  const [usdSharePct, setUsdSharePct] = useState('0');
  const [canonicalFx, setCanonicalFx] = useState<'MEP' | 'OFICIAL' | 'CCL' | 'CRYPTO'>('MEP');
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchSummary = useCallback(
    async (signal: AbortSignal) => {
      if (!activeWorkspace) return null;
      const [summary, planRes] = await Promise.all([
        apiRequest<CopilotSummaryDTO>(`/api/workspaces/${activeWorkspace.id}/copilot`, { signal }),
        apiRequest<{ plan: SavingsPlanDTO }>(`/api/workspaces/${activeWorkspace.id}/savings-plan`, {
          signal,
        }),
      ]);
      return { summary, plan: planRes.plan };
    },
    [activeWorkspace],
  );

  const { data, loading, error, refetch } = useApi(fetchSummary);

  useEffect(() => {
    if (!data) return;
    setFixedExp(data.plan.fixedExpensesReference);
    setMonths(String(data.plan.targetEmergencyMonths));
    setPlanCurr(data.plan.currency);
    setFixedPct(data.plan.rule.fixedPct);
    setFreePct(data.plan.rule.freeSpendingPct);
    setSavingsPct(data.plan.rule.savingsPct);
    setEmergSharePct(data.plan.rule.emergencyShareOfSavingsPct);
    setUsdSharePct(data.plan.rule.usdShareOfSavingsPct);
    setCanonicalFx(data.summary.canonicalFxRateType);
  }, [data]);

  const handleConfirmStage = async (targetStage: NonNullable<CopilotSummaryDTO['suggestedNextStage']>) => {
    if (!activeWorkspace || targetStage === 'ONBOARDING') return;
    setBusy(true);
    setActionError(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/savings-plan/stage`, {
        method: 'POST',
        body: { targetStage },
      });
      setActionMsg(`Etapa actualizada a ${STAGE_LABELS[targetStage]}.`);
      await refetch();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'No se pudo cambiar la etapa');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlanAndFx = async () => {
    if (!activeWorkspace) return;
    setBusy(true);
    setActionError(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/savings-plan`, {
        method: 'PUT',
        body: {
          fixedExpensesReference: normalizeDecimalInput(fixedExp),
          currency: planCurr,
          targetEmergencyMonths: Number.parseInt(months, 10) || 6,
          fixedPct: normalizeDecimalInput(fixedPct),
          freeSpendingPct: normalizeDecimalInput(freePct),
          savingsPct: normalizeDecimalInput(savingsPct),
          emergencyShareOfSavingsPct: normalizeDecimalInput(emergSharePct),
          usdShareOfSavingsPct: normalizeDecimalInput(usdSharePct),
        },
      });
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/settings`, {
        method: 'PATCH',
        body: { canonicalFxRateType: canonicalFx },
      });
      await Promise.all([refreshProfile(), refetch()]);
      setShowPlanEditor(false);
      setActionMsg('Plan de ahorro y FX canonico actualizados.');
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'No se pudo actualizar el plan');
    } finally {
      setBusy(false);
    }
  };

  const summary = data?.summary;
  const canEditPlan = activeWorkspace?.type !== 'SHARED' || activeWorkspace?.role === 'OWNER';

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <WorkspaceBar title="Copiloto de Ahorro" />

        {actionMsg ? (
          <View className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <Text className="text-xs text-emerald-800">{actionMsg}</Text>
          </View>
        ) : null}

        {actionError ? (
          <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
            <Text className="text-xs text-rose-700">{actionError}</Text>
          </View>
        ) : null}

        {loading && !summary ? (
          <View className="py-8 items-center">
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <Text className="text-sm text-rose-800">{error}</Text>
          </View>
        ) : summary ? (
          <>
            <View className="rounded-2xl bg-slate-900 p-5 gap-3">
              <Text className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                {STAGE_LABELS[summary.stage]}
              </Text>
              <View>
                <Text className="text-xs text-slate-300">Patrimonio Total Real Estimado</Text>
                <Text className="text-3xl font-bold text-white mt-0.5">
                  ARS {summary.totalPortfolioArs}
                </Text>
                <Text className="text-sm text-slate-300 mt-1">
                  Equiv. USD {summary.totalPortfolioUsd} · {summary.canonicalFxRateType} · MEP {summary.referenceFxMep} · Cripto {summary.referenceFxCrypto}
                </Text>
              </View>
            </View>

            {summary.suggestedNextStage && canEditPlan ? (
              <View className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 gap-2">
                <Text className="text-sm font-bold text-emerald-950">
                  Sugerencia de etapa: {STAGE_LABELS[summary.suggestedNextStage]}
                </Text>
                <Text className="text-xs text-emerald-800">
                  Confirmalo cuando estes listo para actualizar las recomendaciones del copiloto.
                </Text>
                <Pressable
                  disabled={busy}
                  onPress={() => void handleConfirmStage(summary.suggestedNextStage!)}
                  className="self-start rounded-xl bg-emerald-700 px-4 py-2"
                >
                  <Text className="text-xs font-semibold text-white">Confirmar cambio de etapa</Text>
                </Pressable>
              </View>
            ) : null}

            <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-semibold text-slate-800">Colchon de Liquidez</Text>
                <Text className="text-sm font-bold text-emerald-700">
                  {summary.emergencyProgressPct}%
                </Text>
              </View>
              <View className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <View
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${Math.min(100, Number.parseFloat(summary.emergencyProgressPct) || 0)}%` }}
                />
              </View>
              <Text className="text-xs text-slate-600">
                Liquido actual: ARS {summary.liquidEmergencyArs} / Meta: ARS {summary.targetEmergencyArs}
              </Text>
            </View>

            <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-1">
              <Text className="text-sm font-semibold text-slate-800">
                Fondo Reinvertido Empresa (Acumulado)
              </Text>
              <Text className="text-xl font-bold text-slate-900">
                USD {summary.companyReinvestmentTotalUsd}
              </Text>
              <Text className="text-xs text-slate-500">
                Equivalente ARS {summary.companyReinvestmentTotalArs} separado de tu billetera personal
              </Text>
            </View>

            {canEditPlan ? (
              <View className="rounded-2xl border border-slate-200 bg-white p-4 gap-3">
                <Pressable
                  onPress={() => setShowPlanEditor((v) => !v)}
                  className="flex-row justify-between items-center"
                >
                  <Text className="text-sm font-semibold text-slate-800">
                    Editar Plan de Ahorro y FX Canonico
                  </Text>
                  <Text className="text-xs font-semibold text-emerald-700">
                    {showPlanEditor ? 'Cerrar' : 'Configurar'}
                  </Text>
                </Pressable>

                {showPlanEditor ? (
                  <View className="gap-3 pt-2 border-t border-slate-100">
                    <View className="flex-row gap-2">
                      {FX_OPTIONS.map((fx) => (
                        <Pressable
                          key={fx}
                          onPress={() => setCanonicalFx(fx)}
                          className={`flex-1 items-center rounded-xl py-2 border ${
                            canonicalFx === fx ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                          }`}
                        >
                          <Text className={`text-xs font-semibold ${canonicalFx === fx ? 'text-white' : 'text-slate-700'}`}>
                            {fx}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <View className="flex-row gap-2">
                      <TextInput
                        value={fixedExp}
                        onChangeText={setFixedExp}
                        keyboardType="numeric"
                        placeholder="Gastos fijos ref"
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                      <TextInput
                        value={months}
                        onChangeText={setMonths}
                        keyboardType="numeric"
                        placeholder="Meses"
                        className="w-20 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                    </View>
                    <View className="flex-row gap-2">
                      <TextInput
                        value={fixedPct}
                        onChangeText={setFixedPct}
                        keyboardType="numeric"
                        placeholder="% Fijos"
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                      <TextInput
                        value={freePct}
                        onChangeText={setFreePct}
                        keyboardType="numeric"
                        placeholder="% Libre"
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                      <TextInput
                        value={savingsPct}
                        onChangeText={setSavingsPct}
                        keyboardType="numeric"
                        placeholder="% Ahorro"
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                      />
                    </View>
                    <Pressable
                      disabled={busy}
                      onPress={() => void handleSavePlanAndFx()}
                      className="items-center rounded-xl bg-slate-900 py-2.5"
                    >
                      <Text className="text-xs font-semibold text-white">
                        {busy ? 'Guardando...' : 'Guardar configuracion'}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}

            {summary.alerts.length > 0 ? (
              <View className="gap-2">
                {summary.alerts.map((alert) => (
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
