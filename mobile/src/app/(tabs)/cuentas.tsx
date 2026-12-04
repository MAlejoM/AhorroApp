import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FinancialAccountDTO, SharedGoalDTO } from '@ahorroapp/shared';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, ApiClientError } from '../../lib/apiClient';
import { useApi } from '../../lib/useApi';

export default function AccountsTab() {
  const { activeWorkspace } = useAuth();
  const [name, setName] = useState('FCI Mercado Pago');
  const [balance, setBalance] = useState('0');
  const [tna, setTna] = useState('26');
  const [reconcileValues, setReconcileValues] = useState<Record<string, string>>({});
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(
    async (signal: AbortSignal) => {
      if (!activeWorkspace) return null;
      const [accRes, goalsRes] = await Promise.all([
        apiRequest<{ accounts: FinancialAccountDTO[] }>(
          `/api/workspaces/${activeWorkspace.id}/accounts`,
          { signal },
        ),
        apiRequest<{ goals: SharedGoalDTO[] }>(
          `/api/workspaces/${activeWorkspace.id}/goals`,
          { signal },
        ),
      ]);
      return { accounts: accRes.accounts, goals: goalsRes.goals };
    },
    [activeWorkspace],
  );

  const { data, loading, refetch } = useApi(fetchData);

  const handleCreateAccount = async () => {
    if (!activeWorkspace || !name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/accounts`, {
        method: 'POST',
        body: {
          name: name.trim(),
          institution: 'MERCADO_PAGO',
          currency: 'ARS',
          initialBalance: balance.trim() || '0',
          isLiquidEmergency: true,
          annualNominalRatePct: tna.trim() || undefined,
          visibility: activeWorkspace.type === 'SHARED' ? 'WORKSPACE_SHARED' : 'PRIVATE_TO_OWNER',
        },
      });
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear la cuenta');
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (accountId: string) => {
    const val = reconcileValues[accountId]?.trim();
    if (!activeWorkspace || !val) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/accounts/${accountId}/reconcile`, {
        method: 'POST',
        body: { actualBalance: val },
      });
      setReconcileValues((prev) => ({ ...prev, [accountId]: '' }));
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo conciliar');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGoal = async () => {
    if (!activeWorkspace || !goalTitle.trim() || !goalTarget.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/goals`, {
        method: 'POST',
        body: {
          title: goalTitle.trim(),
          targetAmount: goalTarget.trim(),
          currency: 'USD',
        },
      });
      setGoalTitle('');
      setGoalTarget('');
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear la meta');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <Text className="text-2xl font-bold text-slate-900">Cuentas y Metas</Text>

        {error ? (
          <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
            <Text className="text-xs text-rose-700">{error}</Text>
          </View>
        ) : null}

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-sm font-semibold text-slate-800">Nueva cuenta con rendimiento (FCI)</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Nombre (ej. FCI Mercado Pago)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <View className="flex-row gap-2">
            <TextInput
              value={balance}
              onChangeText={setBalance}
              keyboardType="numeric"
              placeholder="Saldo ARS"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <TextInput
              value={tna}
              onChangeText={setTna}
              keyboardType="numeric"
              placeholder="TNA %"
              className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </View>
          <Pressable
            disabled={busy}
            onPress={() => void handleCreateAccount()}
            className="items-center rounded-xl bg-slate-900 py-3"
          >
            <Text className="text-sm font-semibold text-white">Agregar cuenta FCI</Text>
          </Pressable>
        </View>

        {data?.accounts.map((acc) => (
          <View key={acc.id} className="rounded-2xl border border-slate-200 bg-white p-4 gap-2">
            <View className="flex-row justify-between items-center">
              <Text className="text-base font-bold text-slate-900">{acc.name}</Text>
              <Text className="text-base font-bold text-emerald-700">
                {acc.currency} {acc.estimatedBalance}
              </Text>
            </View>
            <Text className="text-xs text-slate-600">
              {acc.annualNominalRatePct ? `TNA ${acc.annualNominalRatePct}% · Devengado +${acc.accruedSinceAnchor}` : 'Manual'}
              {' · '}Equiv. USD {acc.estimatedUsd}
            </Text>
            <View className="flex-row gap-2 mt-1">
              <TextInput
                value={reconcileValues[acc.id] ?? ''}
                onChangeText={(txt) => setReconcileValues((prev) => ({ ...prev, [acc.id]: txt }))}
                keyboardType="numeric"
                placeholder="Saldo real en tu app"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
              <Pressable
                disabled={busy}
                onPress={() => void handleReconcile(acc.id)}
                className="rounded-xl bg-emerald-700 px-3.5 py-2 justify-center"
              >
                <Text className="text-xs font-semibold text-white">Conciliar</Text>
              </Pressable>
            </View>
          </View>
        ))}

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-sm font-semibold text-slate-800">Metas de ahorro ({activeWorkspace?.name})</Text>
          <View className="flex-row gap-2">
            <TextInput
              value={goalTitle}
              onChangeText={setGoalTitle}
              placeholder="Ej. Viaje / Hogar"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <TextInput
              value={goalTarget}
              onChangeText={setGoalTarget}
              keyboardType="numeric"
              placeholder="Meta USD"
              className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </View>
          <Pressable
            disabled={busy}
            onPress={() => void handleCreateGoal()}
            className="items-center rounded-xl bg-slate-800 py-2.5"
          >
            <Text className="text-xs font-semibold text-white">Crear meta</Text>
          </Pressable>

          {data?.goals.map((g) => (
            <View key={g.id} className="pt-2 border-t border-slate-100 gap-1">
              <View className="flex-row justify-between">
                <Text className="text-sm font-semibold text-slate-900">{g.title}</Text>
                <Text className="text-xs font-bold text-emerald-700">{g.progressPct}%</Text>
              </View>
              <Text className="text-xs text-slate-600">
                {g.currency} {g.currentAmount} / {g.targetAmount}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
