import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError } from '../../lib/apiClient';

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [baseCurrency, setBaseCurrency] = useState<'ARS' | 'USD'>('ARS');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    setLoading(true);
    setError(null);
    try {
      await register({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        baseCurrency,
      });
      router.replace('/(auth)/onboarding');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'No se pudo registrar la cuenta');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="flex-grow justify-center px-6 py-10">
        <View className="max-w-md w-full self-center gap-6">
          <View className="gap-1">
            <Text className="text-3xl font-bold text-slate-900">Crear cuenta</Text>
            <Text className="text-sm text-slate-600">
              En menos de 2 minutos definis tu regla de ahorro y tu presupuesto libre.
            </Text>
          </View>

          <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-4">
            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-slate-700">Nombre</Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Tu nombre"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-slate-700">Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                keyboardType="email-address"
                placeholder="tu@email.com"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-slate-700">Contrasena (min 8 caracteres)</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCorrect={false}
                textContentType="newPassword"
                placeholder="••••••••"
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-slate-700">Moneda base</Text>
              <View className="flex-row gap-2">
                {(['ARS', 'USD'] as const).map((curr) => (
                  <Pressable
                    key={curr}
                    onPress={() => setBaseCurrency(curr)}
                    className={`flex-1 items-center rounded-xl py-2.5 border ${
                      baseCurrency === curr ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text className={`text-xs font-semibold ${baseCurrency === curr ? 'text-white' : 'text-slate-700'}`}>
                      {curr}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {error ? (
              <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
                <Text className="text-xs text-rose-700">{error}</Text>
              </View>
            ) : null}

            <Pressable
              disabled={loading}
              onPress={() => void handleRegister()}
              className="items-center rounded-xl bg-emerald-700 py-3.5 active:opacity-80"
            >
              <Text className="text-sm font-semibold text-white">
                {loading ? 'Creando cuenta...' : 'Continuar'}
              </Text>
            </Pressable>
          </View>

          <View className="flex-row justify-center gap-1">
            <Text className="text-sm text-slate-600">Ya tenes cuenta?</Text>
            <Link href="/(auth)/login" asChild>
              <Pressable>
                <Text className="text-sm font-semibold text-slate-900">Iniciar sesion</Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
