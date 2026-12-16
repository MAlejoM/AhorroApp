import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FreeSpendingStatusDTO } from '@ahorroapp/shared';
import { WorkspaceBar } from '../../components/WorkspaceBar';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError, apiRequest } from '../../lib/apiClient';
import { normalizeDecimalInput } from '../../lib/format';
import { useApi } from '../../lib/useApi';

export default function FreeSpendingTab() {
  const { activeWorkspace } = useAuth();
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseLabel, setExpenseLabel] = useState('');
  const [reconcileAmount, setReconcileAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchStatus = useCallback(
    async (signal: AbortSignal) => {
      if (!activeWorkspace) return null;
      return apiRequest<FreeSpendingStatusDTO>(
        `/api/workspaces/${activeWorkspace.id}/free-spending`,
        { signal },
      );
    },
    [activeWorkspace],
  );

  const { data, loading, error: loadError, refetch } = useApi(fetchStatus);
  const currency = data?.currency ?? activeWorkspace?.baseCurrency ?? 'ARS';

  const handleQuickExpense = async () => {
    const norm = normalizeDecimalInput(expenseAmount);
    if (!activeWorkspace || !norm) return;
    setSubmitting(true);
    setActionError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/free-spending/expenses`, {
        method: 'POST',
        body: { amount: norm, label: expenseLabel.trim() || undefined },
      });
      setExpenseAmount('');
      setExpenseLabel('');
      await refetch();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'No se pudo registrar el gasto');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReconcile = async () => {
    const norm = normalizeDecimalInput(reconcileAmount);
    if (!activeWorkspace || !norm) return;
    setSubmitting(true);
    setActionError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/free-spending/reconcile`, {
        method: 'POST',
        body: { actualRemainingAmount: norm },
      });
      setReconcileAmount('');
      await refetch();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'No se pudo ajustar el saldo');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <View className="gap-1">
          <WorkspaceBar title="Presupuesto Libre" />
          <Text className="text-xs text-slate-600">
            Tu ahorro ya esta separado. Esto es lo que podes gastar tranquilo este mes.
          </Text>
        </View>

        {loading && !data ? <ActivityIndicator /> : null}

        {loadError || actionError ? (
          <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
            <Text className="text-xs text-rose-700">{actionError ?? loadError}</Text>
          </View>
        ) : null}

        {data ? (
          <View className="rounded-2xl bg-emerald-700 p-5 gap-3">
            <View>
              <Text className="text-xs uppercase tracking-wider text-emerald-100">
                Disponible para hoy
              </Text>
              <Text className="text-3xl font-bold text-white mt-0.5">
                {currency} {data.dailyAllowance}
              </Text>
            </View>
            <View className="flex-row justify-between border-t border-emerald-600 pt-3">
              <View>
                <Text className="text-xs text-emerald-100">Cuota semanal</Text>
                <Text className="text-base font-semibold text-white">
                  {currency} {data.weeklyAllowance}
                </Text>
              </View>
              <View>
                <Text className="text-xs text-emerald-100">Restante del mes</Text>
                <Text className="text-base font-semibold text-white">
                  {currency} {data.remainingAmount}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-sm font-semibold text-slate-800">Gasto rapido (2 toques)</Text>
          <View className="flex-row gap-2">
            <TextInput
              value={expenseAmount}
              onChangeText={setExpenseAmount}
              keyboardType="numeric"
              placeholder={`Monto ${currency}`}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <TextInput
              value={expenseLabel}
              onChangeText={setExpenseLabel}
              placeholder="Etiqueta (opcional)"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </View>
          <Pressable
            disabled={submitting}
            onPress={() => void handleQuickExpense()}
            className="items-center rounded-xl bg-slate-900 py-3"
          >
            <Text className="text-sm font-semibold text-white">Descontar gasto</Text>
          </Pressable>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-sm font-semibold text-slate-800">Ajustar saldo real restante</Text>
          <Text className="text-xs text-slate-500">
            Si no queres anotar cada gasto, escribi cuanto te queda hoy en tu cuenta corriente.
          </Text>
          <View className="flex-row gap-2">
            <TextInput
              value={reconcileAmount}
              onChangeText={setReconcileAmount}
              keyboardType="numeric"
              placeholder={`Saldo real (${currency})`}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <Pressable
              disabled={submitting}
              onPress={() => void handleReconcile()}
              className="items-center justify-center rounded-xl bg-emerald-700 px-4 py-2"
            >
              <Text className="text-sm font-semibold text-white">Ajustar</Text>
            </Pressable>
          </View>
        </View>

        {data && data.recentExpenses.length > 0 ? (
          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-2">
            <Text className="text-sm font-semibold text-slate-800">Ultimos movimientos</Text>
            {data.recentExpenses.map((item) => (
              <View key={item.id} className="flex-row justify-between py-1.5 border-b border-slate-100">
                <Text className="text-sm text-slate-700">{item.label}</Text>
                <Text className="text-sm font-medium text-slate-900">
                  {currency} {item.amount}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
