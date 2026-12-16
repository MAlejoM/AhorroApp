import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type {
  AccountMovementDTO,
  CurrencyCode,
  FinancialAccountDTO,
  SharedGoalDTO,
} from '@ahorroapp/shared';
import { WorkspaceBar } from '../../components/WorkspaceBar';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError, apiRequest } from '../../lib/apiClient';
import { normalizeDecimalInput } from '../../lib/format';
import { useApi } from '../../lib/useApi';

type InstitutionOption = FinancialAccountDTO['institution'];

const INSTITUTIONS: Array<{ key: InstitutionOption; label: string }> = [
  { key: 'MERCADO_PAGO', label: 'Mercado Pago' },
  { key: 'COCOS', label: 'Cocos' },
  { key: 'BINANCE', label: 'Binance' },
  { key: 'PPI', label: 'PPI' },
  { key: 'BANK', label: 'Banco' },
  { key: 'CASH', label: 'Efectivo' },
  { key: 'OTHER', label: 'Otro' },
];

const CURRENCIES: CurrencyCode[] = ['ARS', 'USD', 'USDT', 'BTC', 'ETH'];

export default function AccountsTab() {
  const { activeWorkspace } = useAuth();
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState<InstitutionOption>('MERCADO_PAGO');
  const [currency, setCurrency] = useState<CurrencyCode>('ARS');
  const [balance, setBalance] = useState('0');
  const [tna, setTna] = useState('');
  const [isLiquidEmergency, setIsLiquidEmergency] = useState(true);
  const [visibility, setVisibility] = useState<'PRIVATE_TO_OWNER' | 'WORKSPACE_SHARED'>(
    activeWorkspace?.type === 'SHARED' ? 'WORKSPACE_SHARED' : 'PRIVATE_TO_OWNER',
  );

  const [reconcileValues, setReconcileValues] = useState<Record<string, string>>({});
  const [reconcileTnas, setReconcileTnas] = useState<Record<string, string>>({});
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTna, setEditTna] = useState('');

  const [movementsAccountId, setMovementsAccountId] = useState<string | null>(null);
  const [movements, setMovements] = useState<AccountMovementDTO[]>([]);

  const [fromAccId, setFromAccId] = useState<string>('');
  const [toAccId, setToAccId] = useState<string>('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferTargetAmount, setTransferTargetAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');

  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrency, setGoalCurrency] = useState<'ARS' | 'USD'>('USD');
  const [contribValues, setContribValues] = useState<Record<string, string>>({});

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

  const { data, loading, error: loadError, refetch } = useApi(fetchData);

  const handleCreateAccount = async () => {
    if (!activeWorkspace || !name.trim()) {
      setError('Ingresa un nombre para la cuenta');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const normalizedTna = normalizeDecimalInput(tna);
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/accounts`, {
        method: 'POST',
        body: {
          name: name.trim(),
          institution,
          currency,
          initialBalance: normalizeDecimalInput(balance) || '0',
          isLiquidEmergency,
          annualNominalRatePct: normalizedTna || undefined,
          visibility: activeWorkspace.type === 'SHARED' ? visibility : 'PRIVATE_TO_OWNER',
        },
      });
      setName('');
      setBalance('0');
      setTna('');
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo crear la cuenta');
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (accountId: string) => {
    const val = normalizeDecimalInput(reconcileValues[accountId] ?? '');
    if (!activeWorkspace || !val) return;
    const tnaVal = normalizeDecimalInput(reconcileTnas[accountId] ?? '');
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/accounts/${accountId}/reconcile`, {
        method: 'POST',
        body: {
          actualBalance: val,
          ...(tnaVal ? { annualNominalRatePct: tnaVal } : {}),
        },
      });
      setReconcileValues((prev) => ({ ...prev, [accountId]: '' }));
      setReconcileTnas((prev) => ({ ...prev, [accountId]: '' }));
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo conciliar');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (accountId: string) => {
    if (!activeWorkspace || !editName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const normTna = normalizeDecimalInput(editTna);
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/accounts/${accountId}`, {
        method: 'PATCH',
        body: {
          name: editName.trim(),
          annualNominalRatePct: normTna ? normTna : null,
        },
      });
      setEditingAccountId(null);
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo actualizar la cuenta');
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveAccount = async (accountId: string) => {
    if (!activeWorkspace) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/accounts/${accountId}`, {
        method: 'DELETE',
      });
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo archivar la cuenta');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMovements = async (accountId: string) => {
    if (!activeWorkspace) return;
    if (movementsAccountId === accountId) {
      setMovementsAccountId(null);
      setMovements([]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ movements: AccountMovementDTO[] }>(
        `/api/workspaces/${activeWorkspace.id}/accounts/${accountId}/movements`,
      );
      setMovementsAccountId(accountId);
      setMovements(res.movements);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudieron cargar movimientos');
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async () => {
    const accounts = data?.accounts ?? [];
    const sourceId = fromAccId || accounts[0]?.id;
    const targetId = toAccId || accounts[1]?.id;
    if (!activeWorkspace || !sourceId || !targetId || !transferAmount.trim()) return;

    setBusy(true);
    setError(null);
    try {
      const normAmount = normalizeDecimalInput(transferAmount);
      const normTarget = normalizeDecimalInput(transferTargetAmount);
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/accounts/transfer`, {
        method: 'POST',
        body: {
          fromAccountId: sourceId,
          toAccountId: targetId,
          amount: normAmount,
          ...(normTarget ? { targetAmount: normTarget } : {}),
          note: transferNote.trim() || undefined,
        },
      });
      setTransferAmount('');
      setTransferTargetAmount('');
      setTransferNote('');
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo transferir');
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
          targetAmount: normalizeDecimalInput(goalTarget),
          currency: goalCurrency,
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

  const handleAddContribution = async (goalId: string) => {
    const raw = normalizeDecimalInput(contribValues[goalId] ?? '');
    if (!activeWorkspace || !raw) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/goals/${goalId}/contributions`, {
        method: 'POST',
        body: { amount: raw },
      });
      setContribValues((prev) => ({ ...prev, [goalId]: '' }));
      await refetch();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo registrar el aporte');
    } finally {
      setBusy(false);
    }
  };

  const accounts = data?.accounts ?? [];
  const effectiveFrom = accounts.find((a) => a.id === fromAccId) ?? accounts[0];
  const effectiveTo = accounts.find((a) => a.id === toAccId) ?? accounts[1];
  const needsCrossCurrencyAmount =
    Boolean(effectiveFrom && effectiveTo && effectiveFrom.currency !== effectiveTo.currency);

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refetch()} />}
      >
        <WorkspaceBar title="Cuentas y Metas" />

        {error || loadError ? (
          <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
            <Text className="text-xs text-rose-700">{error ?? loadError}</Text>
          </View>
        ) : null}

        {loading && !data ? <ActivityIndicator /> : null}

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-sm font-semibold text-slate-800">Nueva cuenta real</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Nombre (ej. FCI Cocos / Binance Earn / Banco)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />

          <View className="flex-row flex-wrap gap-1.5">
            {INSTITUTIONS.map((inst) => (
              <Pressable
                key={inst.key}
                onPress={() => setInstitution(inst.key)}
                className={`rounded-full px-3 py-1 border ${
                  institution === inst.key
                    ? 'bg-slate-900 border-slate-900'
                    : 'bg-white border-slate-300'
                }`}
              >
                <Text
                  className={`text-[11px] font-semibold ${
                    institution === inst.key ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {inst.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <View className="flex-row gap-1.5">
            {CURRENCIES.map((curr) => (
              <Pressable
                key={curr}
                onPress={() => setCurrency(curr)}
                className={`flex-1 items-center rounded-xl py-2 border ${
                  currency === curr ? 'bg-emerald-700 border-emerald-700' : 'bg-white border-slate-300'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${currency === curr ? 'text-white' : 'text-slate-700'}`}
                >
                  {curr}
                </Text>
              </Pressable>
            ))}
          </View>

          <View className="flex-row gap-2">
            <TextInput
              value={balance}
              onChangeText={setBalance}
              keyboardType="numeric"
              placeholder={`Saldo inicial (${currency})`}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <TextInput
              value={tna}
              onChangeText={setTna}
              keyboardType="numeric"
              placeholder="TNA % (opc)"
              className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </View>

          <View className="flex-row flex-wrap gap-2">
            <Pressable
              onPress={() => setIsLiquidEmergency((v) => !v)}
              className={`rounded-xl px-3 py-2 border ${
                isLiquidEmergency ? 'bg-emerald-50 border-emerald-600' : 'bg-white border-slate-300'
              }`}
            >
              <Text className="text-xs font-semibold text-slate-800">
                {isLiquidEmergency ? '✓ Cuenta como colchon liquido' : 'No es colchon liquido'}
              </Text>
            </Pressable>

            {activeWorkspace?.type === 'SHARED' ? (
              <Pressable
                onPress={() =>
                  setVisibility((v) =>
                    v === 'WORKSPACE_SHARED' ? 'PRIVATE_TO_OWNER' : 'WORKSPACE_SHARED',
                  )
                }
                className="rounded-xl px-3 py-2 border border-slate-300 bg-white"
              >
                <Text className="text-xs font-semibold text-slate-800">
                  {visibility === 'WORKSPACE_SHARED' ? 'Visible en pareja' : 'Privada (solo vos)'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            disabled={busy}
            onPress={() => void handleCreateAccount()}
            className="items-center rounded-xl bg-slate-900 py-3"
          >
            <Text className="text-sm font-semibold text-white">Agregar cuenta</Text>
          </Pressable>
        </View>

        {accounts.map((acc) => (
          <View key={acc.id} className="rounded-2xl border border-slate-200 bg-white p-4 gap-2.5">
            <View className="flex-row justify-between items-center">
              <View className="flex-1">
                <Text className="text-base font-bold text-slate-900">{acc.name}</Text>
                <Text className="text-[11px] text-slate-500">
                  {acc.institution} · {acc.visibility === 'WORKSPACE_SHARED' ? 'Compartida' : 'Privada'}
                  {acc.isLiquidEmergency ? ' · Colchon' : ''}
                </Text>
              </View>
              <Text className="text-base font-bold text-emerald-700">
                {acc.currency} {acc.estimatedBalance}
              </Text>
            </View>

            <Text className="text-xs text-slate-600">
              {acc.annualNominalRatePct
                ? `TNA ${acc.annualNominalRatePct}% · Devengado +${acc.accruedSinceAnchor}`
                : 'Manual'}
              {' · '}ARS {acc.estimatedArs} · USD {acc.estimatedUsd}
            </Text>

            <View className="flex-row gap-2">
              <TextInput
                value={reconcileValues[acc.id] ?? ''}
                onChangeText={(txt) => setReconcileValues((prev) => ({ ...prev, [acc.id]: txt }))}
                keyboardType="numeric"
                placeholder="Nuevo saldo real"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
              <TextInput
                value={reconcileTnas[acc.id] ?? ''}
                onChangeText={(txt) => setReconcileTnas((prev) => ({ ...prev, [acc.id]: txt }))}
                keyboardType="numeric"
                placeholder="TNA"
                className="w-20 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
              <Pressable
                disabled={busy}
                onPress={() => void handleReconcile(acc.id)}
                className="rounded-xl bg-emerald-700 px-3.5 py-2 justify-center"
              >
                <Text className="text-xs font-semibold text-white">Conciliar</Text>
              </Pressable>
            </View>

            <View className="flex-row gap-3 pt-1">
              <Pressable
                onPress={() => {
                  if (editingAccountId === acc.id) {
                    setEditingAccountId(null);
                  } else {
                    setEditingAccountId(acc.id);
                    setEditName(acc.name);
                    setEditTna(acc.annualNominalRatePct ?? '');
                  }
                }}
              >
                <Text className="text-xs font-semibold text-slate-700">
                  {editingAccountId === acc.id ? 'Cancelar edicion' : 'Editar'}
                </Text>
              </Pressable>
              <Pressable onPress={() => void handleToggleMovements(acc.id)}>
                <Text className="text-xs font-semibold text-emerald-700">
                  {movementsAccountId === acc.id ? 'Ocultar historial' : 'Movimientos'}
                </Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => void handleArchiveAccount(acc.id)}>
                <Text className="text-xs font-semibold text-rose-700">Archivar</Text>
              </Pressable>
            </View>

            {editingAccountId === acc.id ? (
              <View className="flex-row gap-2 pt-2 border-t border-slate-100">
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Nombre"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
                <TextInput
                  value={editTna}
                  onChangeText={setEditTna}
                  keyboardType="numeric"
                  placeholder="TNA"
                  className="w-20 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
                <Pressable
                  disabled={busy}
                  onPress={() => void handleSaveEdit(acc.id)}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 justify-center"
                >
                  <Text className="text-xs font-semibold text-white">Guardar</Text>
                </Pressable>
              </View>
            ) : null}

            {movementsAccountId === acc.id ? (
              <View className="pt-2 border-t border-slate-100 gap-1">
                {movements.length === 0 ? (
                  <Text className="text-xs text-slate-500">Sin movimientos registrados.</Text>
                ) : (
                  movements.slice(0, 8).map((m) => (
                    <View key={m.id} className="flex-row justify-between">
                      <Text className="text-xs text-slate-600">
                        {m.kind} · {m.note ?? '-'}
                      </Text>
                      <Text className="text-xs font-semibold text-slate-800">
                        {m.amount} (Saldo {m.balanceAfter})
                      </Text>
                    </View>
                  ))
                )}
              </View>
            ) : null}
          </View>
        ))}

        {accounts.length >= 2 ? (
          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
            <Text className="text-sm font-semibold text-slate-800">Transferir entre cuentas</Text>
            <View className="gap-1">
              <Text className="text-xs text-slate-600">Origen</Text>
              <View className="flex-row flex-wrap gap-1.5">
                {accounts.map((acc) => (
                  <Pressable
                    key={`from-${acc.id}`}
                    onPress={() => setFromAccId(acc.id)}
                    className={`rounded-full px-3 py-1 border ${
                      effectiveFrom?.id === acc.id
                        ? 'bg-slate-900 border-slate-900'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text
                      className={`text-xs ${effectiveFrom?.id === acc.id ? 'text-white' : 'text-slate-700'}`}
                    >
                      {acc.name} ({acc.currency})
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View className="gap-1">
              <Text className="text-xs text-slate-600">Destino</Text>
              <View className="flex-row flex-wrap gap-1.5">
                {accounts.map((acc) => (
                  <Pressable
                    key={`to-${acc.id}`}
                    onPress={() => setToAccId(acc.id)}
                    className={`rounded-full px-3 py-1 border ${
                      effectiveTo?.id === acc.id
                        ? 'bg-emerald-700 border-emerald-700'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text
                      className={`text-xs ${effectiveTo?.id === acc.id ? 'text-white' : 'text-slate-700'}`}
                    >
                      {acc.name} ({acc.currency})
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View className="flex-row gap-2">
              <TextInput
                value={transferAmount}
                onChangeText={setTransferAmount}
                keyboardType="numeric"
                placeholder={`Monto ${effectiveFrom?.currency ?? ''}`}
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              {needsCrossCurrencyAmount ? (
                <TextInput
                  value={transferTargetAmount}
                  onChangeText={setTransferTargetAmount}
                  keyboardType="numeric"
                  placeholder={`Recibido ${effectiveTo?.currency ?? ''}`}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              ) : null}
            </View>
            <TextInput
              value={transferNote}
              onChangeText={setTransferNote}
              placeholder="Nota (opcional)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
            <Pressable
              disabled={busy}
              onPress={() => void handleTransfer()}
              className="items-center rounded-xl bg-slate-900 py-2.5"
            >
              <Text className="text-xs font-semibold text-white">Ejecutar transferencia</Text>
            </Pressable>
          </View>
        ) : null}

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
              placeholder={`Meta ${goalCurrency}`}
              className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </View>
          <View className="flex-row gap-2">
            {(['USD', 'ARS'] as const).map((curr) => (
              <Pressable
                key={`gcurr-${curr}`}
                onPress={() => setGoalCurrency(curr)}
                className={`flex-1 items-center rounded-xl py-1.5 border ${
                  goalCurrency === curr ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                }`}
              >
                <Text className={`text-xs font-semibold ${goalCurrency === curr ? 'text-white' : 'text-slate-700'}`}>
                  {curr}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            disabled={busy}
            onPress={() => void handleCreateGoal()}
            className="items-center rounded-xl bg-slate-800 py-2.5"
          >
            <Text className="text-xs font-semibold text-white">Crear meta</Text>
          </Pressable>

          {data?.goals.map((g) => (
            <View key={g.id} className="pt-3 border-t border-slate-100 gap-2">
              <View className="flex-row justify-between">
                <Text className="text-sm font-semibold text-slate-900">{g.title}</Text>
                <Text className="text-xs font-bold text-emerald-700">{g.progressPct}%</Text>
              </View>
              <Text className="text-xs text-slate-600">
                {g.currency} {g.currentAmount} / {g.targetAmount}
              </Text>
              <View className="flex-row gap-2">
                <TextInput
                  value={contribValues[g.id] ?? ''}
                  onChangeText={(txt) => setContribValues((prev) => ({ ...prev, [g.id]: txt }))}
                  keyboardType="numeric"
                  placeholder={`Aportar ${g.currency}`}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
                <Pressable
                  disabled={busy}
                  onPress={() => void handleAddContribution(g.id)}
                  className="rounded-xl bg-emerald-700 px-3.5 py-2 justify-center"
                >
                  <Text className="text-xs font-semibold text-white">Aportar</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
