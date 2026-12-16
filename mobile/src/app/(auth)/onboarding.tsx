import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, ApiClientError } from '../../lib/apiClient';
import { normalizeDecimalInput } from '../../lib/format';

export default function OnboardingScreen() {
  const router = useRouter();
  const { activeWorkspace } = useAuth();
  const [mode, setMode] = useState<'SIMPLE' | 'COMPLETO'>('COMPLETO');
  const [currency, setCurrency] = useState<'ARS' | 'USD'>(activeWorkspace?.baseCurrency ?? 'ARS');
  const [fixedExpenses, setFixedExpenses] = useState('220000');
  const [emergencyMonths, setEmergencyMonths] = useState('6');
  const [fixedPct, setFixedPct] = useState('20');
  const [freePct, setFreePct] = useState('15');
  const [savingsPct, setSavingsPct] = useState('65');
  const [emergencySharePct, setEmergencySharePct] = useState('100');
  const [usdSharePct, setUsdSharePct] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectPreset = (selectedMode: 'SIMPLE' | 'COMPLETO') => {
    setMode(selectedMode);
    if (selectedMode === 'SIMPLE') {
      setFixedPct('50');
      setFreePct('30');
      setSavingsPct('20');
      setEmergencyMonths('4');
    } else {
      setFixedPct('20');
      setFreePct('15');
      setSavingsPct('65');
      setEmergencyMonths('6');
    }
  };

  const handleSave = async () => {
    if (!activeWorkspace) {
      setError('Workspace no disponible. Inicia sesion nuevamente.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${activeWorkspace.id}/savings-plan`, {
        method: 'PUT',
        body: {
          fixedExpensesReference: normalizeDecimalInput(fixedExpenses),
          currency,
          targetEmergencyMonths: Number.parseInt(emergencyMonths, 10) || 6,
          fixedPct: normalizeDecimalInput(fixedPct),
          freeSpendingPct: normalizeDecimalInput(freePct),
          savingsPct: normalizeDecimalInput(savingsPct),
          emergencyShareOfSavingsPct: normalizeDecimalInput(emergencySharePct),
          usdShareOfSavingsPct: normalizeDecimalInput(usdSharePct),
        },
      });
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo guardar el plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="px-6 py-8 gap-5 max-w-lg w-full self-center">
        <View className="gap-1">
          <Text className="text-2xl font-bold text-slate-900">Configura tu plan inicial</Text>
          <Text className="text-sm text-slate-600">
            Elegi un perfil base y moneda (podes ajustarlo cuando quieras desde el Copiloto).
          </Text>
        </View>

        <View className="flex-row gap-3">
          <Pressable
            onPress={() => selectPreset('COMPLETO')}
            className={`flex-1 rounded-2xl border p-4 ${
              mode === 'COMPLETO' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'
            }`}
          >
            <Text className="text-sm font-bold text-slate-900">Inversor (20/15/65)</Text>
            <Text className="text-xs text-slate-600 mt-1">
              Pocos gastos fijos, alta capitalizacion en FCI/USD.
            </Text>
          </Pressable>
          <Pressable
            onPress={() => selectPreset('SIMPLE')}
            className={`flex-1 rounded-2xl border p-4 ${
              mode === 'SIMPLE' ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'
            }`}
          >
            <Text className="text-sm font-bold text-slate-900">Orden Simple (50/30/20)</Text>
            <Text className="text-xs text-slate-600 mt-1">
              Foco en ordenar gastos sin culpa con tope semanal.
            </Text>
          </Pressable>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-4">
          <View className="flex-row gap-2">
            {(['ARS', 'USD'] as const).map((curr) => (
              <Pressable
                key={curr}
                onPress={() => setCurrency(curr)}
                className={`flex-1 items-center rounded-xl py-2 border ${
                  currency === curr ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                }`}
              >
                <Text className={`text-xs font-semibold ${currency === curr ? 'text-white' : 'text-slate-700'}`}>
                  Plan en {curr}
                </Text>
              </Pressable>
            ))}
          </View>

          <View className="gap-1">
            <Text className="text-xs font-semibold text-slate-700">
              Gastos fijos mensuales estimados ({currency})
            </Text>
            <TextInput
              value={fixedExpenses}
              onChangeText={setFixedExpenses}
              keyboardType="numeric"
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </View>

          <View className="gap-1">
            <Text className="text-xs font-semibold text-slate-700">Meses de colchon de emergencia</Text>
            <TextInput
              value={emergencyMonths}
              onChangeText={setEmergencyMonths}
              keyboardType="numeric"
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </View>

          <View className="flex-row gap-2">
            <View className="flex-1 gap-1">
              <Text className="text-xs font-semibold text-slate-700">% Fijos</Text>
              <TextInput
                value={fixedPct}
                onChangeText={setFixedPct}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-xs font-semibold text-slate-700">% Libre</Text>
              <TextInput
                value={freePct}
                onChangeText={setFreePct}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-xs font-semibold text-slate-700">% Ahorro</Text>
              <TextInput
                value={savingsPct}
                onChangeText={setSavingsPct}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
          </View>

          <View className="flex-row gap-2">
            <View className="flex-1 gap-1">
              <Text className="text-xs font-semibold text-slate-700">% Ahorro Colchon</Text>
              <TextInput
                value={emergencySharePct}
                onChangeText={setEmergencySharePct}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
            <View className="flex-1 gap-1">
              <Text className="text-xs font-semibold text-slate-700">% Ahorro USD</Text>
              <TextInput
                value={usdSharePct}
                onChangeText={setUsdSharePct}
                keyboardType="numeric"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </View>
          </View>

          {error ? (
            <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
              <Text className="text-xs text-rose-700">{error}</Text>
            </View>
          ) : null}

          <Pressable
            disabled={saving}
            onPress={() => void handleSave()}
            className="items-center rounded-xl bg-slate-900 py-3.5"
          >
            <Text className="text-sm font-semibold text-white">
              {saving ? 'Guardando...' : 'Empezar a usar AhorroApp'}
            </Text>
          </Pressable>

          <Pressable onPress={() => router.replace('/(tabs)')} className="items-center py-2">
            <Text className="text-xs text-slate-500">Configurar mas tarde</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
