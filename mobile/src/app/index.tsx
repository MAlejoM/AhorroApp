import { Redirect } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';

export default function EntryGate() {
  const { user, loadingSession, biometricLocked, unlockWithBiometrics, logout } = useAuth();

  if (loadingSession) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 gap-3">
        <ActivityIndicator size="large" color="#0f172a" />
        <Text className="text-sm text-slate-600">Cargando tu sesion...</Text>
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (biometricLocked) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 px-6 gap-4">
        <Text className="text-2xl font-bold text-slate-900">AhorroApp Bloqueada</Text>
        <Text className="text-sm text-center text-slate-600">
          Usa Face ID o tu huella para acceder a tu informacion financiera.
        </Text>
        <Pressable
          onPress={() => void unlockWithBiometrics()}
          className="w-full max-w-xs items-center rounded-xl bg-slate-900 py-3.5"
        >
          <Text className="text-sm font-semibold text-white">Desbloquear</Text>
        </Pressable>
        <Pressable onPress={() => void logout()} className="py-2">
          <Text className="text-xs text-slate-500">Cerrar sesion</Text>
        </Pressable>
      </View>
    );
  }

  return <Redirect href="/(tabs)" />;
}
