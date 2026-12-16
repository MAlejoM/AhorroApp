import '../../global.css';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../context/AuthContext';

interface ErrorBoundaryState {
  hasError: boolean;
}

class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override render() {
    if (this.state.hasError) {
      return (
        <View className="flex-1 items-center justify-center bg-slate-50 px-6 gap-4">
          <Text className="text-xl font-bold text-slate-900">Algo salio mal</Text>
          <Text className="text-sm text-center text-slate-600">
            Ocurrio un error inesperado en la interfaz. Podes reintentar sin perder tus datos.
          </Text>
          <Pressable
            onPress={() => this.setState({ hasError: false })}
            className="rounded-xl bg-slate-900 px-5 py-3"
          >
            <Text className="text-sm font-semibold text-white">Reintentar</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function RootLayout() {
  return (
    <RootErrorBoundary>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
      </AuthProvider>
    </RootErrorBoundary>
  );
}
