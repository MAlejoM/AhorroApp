import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError } from '../../lib/apiClient';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await login({ email: email.trim(), password });
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo iniciar sesion');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="flex-grow justify-center px-6 py-10">
        <View className="max-w-md w-full self-center gap-6">
          <View className="gap-1">
            <Text className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
              Pagate a vos mismo primero
            </Text>
            <Text className="text-3xl font-bold text-slate-900">AhorroApp</Text>
            <Text className="text-sm text-slate-600">
              Copiloto bimonetario de ahorro, FCI y presupuesto libre.
            </Text>
          </View>

          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-4">
            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-slate-700">Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="tu@email.com"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-slate-700">Contrasena</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </View>

            {error ? (
              <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
                <Text className="text-xs text-rose-700">{error}</Text>
              </View>
            ) : null}

            <Pressable
              disabled={loading}
              onPress={() => void handleLogin()}
              className="items-center rounded-xl bg-slate-900 py-3.5 active:opacity-80"
            >
              <Text className="text-sm font-semibold text-white">
                {loading ? 'Ingresando...' : 'Iniciar sesion'}
              </Text>
            </Pressable>
          </View>

          <View className="flex-row justify-center gap-1">
            <Text className="text-sm text-slate-600">No tenes cuenta?</Text>
            <Link href="/(auth)/register" asChild>
              <Pressable>
                <Text className="text-sm font-semibold text-emerald-700">Crear cuenta</Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
