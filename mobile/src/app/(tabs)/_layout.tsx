import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';

export default function TabsLayout() {
  const { user, loadingSession, biometricLocked } = useAuth();

  if (loadingSession) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0f172a" />
      </View>
    );
  }

  if (!user || biometricLocked) {
    return <Redirect href="/" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#047857',
        tabBarInactiveTintColor: '#64748b',
        tabBarStyle: { borderTopColor: '#e2e8f0', backgroundColor: '#ffffff' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Copiloto',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '700' }}>◎</Text>,
        }}
      />
      <Tabs.Screen
        name="libre"
        options={{
          title: 'Libre',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '700' }}>$</Text>,
        }}
      />
      <Tabs.Screen
        name="ingresos"
        options={{
          title: 'Ingresos',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '700' }}>+</Text>,
        }}
      />
      <Tabs.Screen
        name="cuentas"
        options={{
          title: 'Cuentas',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '700' }}>▤</Text>,
        }}
      />
      <Tabs.Screen
        name="simulador"
        options={{
          title: 'Simulador',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '700' }}>↗</Text>,
        }}
      />
      <Tabs.Screen
        name="perfil"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '700' }}>⚙</Text>,
        }}
      />
    </Tabs>
  );
}
