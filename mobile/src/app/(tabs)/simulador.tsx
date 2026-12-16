import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  calculateCompoundProjection,
  type FxRateDTO,
  type SavingsPlanDTO,
} from '@ahorroapp/shared';
import { CompoundChartSvg } from '../../components/CompoundChartSvg';
import { WorkspaceBar } from '../../components/WorkspaceBar';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/apiClient';
import { normalizeDecimalInput, parseSafeFloat } from '../../lib/format';
import { useApi } from '../../lib/useApi';

export default function SimulatorTab() {
  const { activeWorkspace } = useAuth();
  const [hours, setHours] = useState('35');
  const [netHourlyUsd, setNetHourlyUsd] = useState('18');
  const [fxRate, setFxRate] = useState('1400');
  const [savingsPct, setSavingsPct] = useState('65');
  const [tnaPct, setTnaPct] = useState('26');
  const [initialBalance, setInitialBalance] = useState('0');
  const [months, setMonths] = useState<number>(12);

  const fetchDefaults = useCallback(
    async (signal: AbortSignal) => {
      if (!activeWorkspace) return null;
      const [planRes, fxRes] = await Promise.all([
        apiRequest<{ plan: SavingsPlanDTO }>(`/api/workspaces/${activeWorkspace.id}/savings-plan`, {
          signal,
        }),
        apiRequest<{ rates: FxRateDTO[] }>('/api/fx/latest', { signal }),
      ]);
      return { plan: planRes.plan, rates: fxRes.rates };
    },
    [activeWorkspace],
  );

  const { data } = useApi(fetchDefaults);

  useEffect(() => {
    if (!data) return;
    setSavingsPct(data.plan.rule.savingsPct);
    const fxType = activeWorkspace?.canonicalFxRateType ?? 'MEP';
    const match = data.rates.find((r) => r.rateType === fxType) ?? data.rates[0];
    if (match) {
      setFxRate(Number.parseFloat(match.sellRate).toFixed(2));
    }
  }, [data, activeWorkspace?.canonicalFxRateType]);

  const monthlyContributionArs = useMemo(() => {
    const h = parseSafeFloat(hours);
    const rate = parseSafeFloat(netHourlyUsd);
    const fx = parseSafeFloat(fxRate);
    const pct = parseSafeFloat(savingsPct);
    return ((h * rate * fx * pct) / 100).toFixed(2);
  }, [hours, netHourlyUsd, fxRate, savingsPct]);

  const projection = useMemo(
    () =>
      calculateCompoundProjection({
        initialBalance: normalizeDecimalInput(initialBalance) || '0',
        monthlyContribution: monthlyContributionArs,
        annualNominalRatePct: normalizeDecimalInput(tnaPct) || '0',
        months,
        fxRate: normalizeDecimalInput(fxRate) || '1',
      }),
    [initialBalance, monthlyContributionArs, tnaPct, months, fxRate],
  );

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center">
        <View className="gap-1">
          <WorkspaceBar title="Simulador Interactivo" />
          <Text className="text-xs text-slate-600">
            Proyeccion de interes compuesto FCI ({projection.effectiveMonthlyRatePct}% efectivo mensual)
          </Text>
        </View>

        <View className="rounded-2xl bg-slate-900 p-5 gap-2">
          <Text className="text-xs text-slate-300">Saldo proyectado a {months} meses</Text>
          <Text className="text-3xl font-bold text-white">ARS {projection.finalBalance}</Text>
          <Text className="text-xs text-emerald-400">
            Capital: ARS {projection.finalContributed} · Intereses: +ARS {projection.finalInterest} · Equiv. USD {projection.finalBalanceUsd}
          </Text>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-4">
          <CompoundChartSvg points={projection.points} />
        </View>

        <View className="flex-row gap-2">
          {[3, 6, 12, 24].map((horizon) => (
            <Pressable
              key={horizon}
              onPress={() => setMonths(horizon)}
              className={`flex-1 items-center rounded-xl py-2.5 border ${
                months === horizon ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
              }`}
            >
              <Text className={`text-xs font-semibold ${months === horizon ? 'text-white' : 'text-slate-700'}`}>
                {horizon} meses
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-xs font-semibold text-slate-700">
            Aporte mensual estimado: ARS {monthlyContributionArs}
          </Text>
          <View className="flex-row gap-2">
            <View className="flex-1 gap-1">
              <Text className="text-xs text-slate-500">Horas/mes</Text>
              <TextInput
                value={hours}
                onChangeText={setHours}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-xs text-slate-500">USD/h neto</Text>
              <TextInput
                value={netHourlyUsd}
                onChangeText={setNetHourlyUsd}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-xs text-slate-500">Dolar ARS</Text>
              <TextInput
                value={fxRate}
                onChangeText={setFxRate}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
          </View>
          <View className="flex-row gap-2">
            <View className="flex-1 gap-1">
              <Text className="text-xs text-slate-500">% Ahorro</Text>
              <TextInput
                value={savingsPct}
                onChangeText={setSavingsPct}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-xs text-slate-500">TNA FCI %</Text>
              <TextInput
                value={tnaPct}
                onChangeText={setTnaPct}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-xs text-slate-500">Saldo inicial</Text>
              <TextInput
                value={initialBalance}
                onChangeText={setInitialBalance}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
