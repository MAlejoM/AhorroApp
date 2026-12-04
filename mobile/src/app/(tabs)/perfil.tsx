import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { WorkspaceInvitationDTO } from '@ahorroapp/shared';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, ApiClientError } from '../../lib/apiClient';

export default function ProfileTab() {
  const { user, activeWorkspace, refreshProfile, logout, deleteAccount } = useAuth();
  const [sharedName, setSharedName] = useState('Nosotros');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateShared = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest('/api/workspaces/shared', {
        method: 'POST',
        body: { name: sharedName.trim() || 'Nosotros', baseCurrency: 'ARS' },
      });
      await refreshProfile();
      setStatusMsg('Espacio compartido creado. Cambia de workspace desde la pestana Copiloto.');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Error al crear espacio compartido');
    }
  };

  const handleInvite = async () => {
    if (!activeWorkspace || !inviteEmail.trim()) return;
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ invitation: WorkspaceInvitationDTO }>(
        `/api/workspaces/${activeWorkspace.id}/invitations`,
        {
          method: 'POST',
          body: { invitedEmail: inviteEmail.trim() },
        },
      );
      setGeneratedCode(res.invitation.inviteCode);
      setInviteEmail('');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo generar invitacion');
    }
  };

  const handleAcceptInvite = async () => {
    if (!inviteCodeInput.trim()) return;
    setErrorMsg(null);
    try {
      await apiRequest('/api/workspaces/invitations/accept', {
        method: 'POST',
        body: { code: inviteCodeInput.trim() },
      });
      await refreshProfile();
      setInviteCodeInput('');
      setStatusMsg('Te uniste al espacio compartido correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Codigo invalido');
    }
  };

  const handleToggleBiometrics = async () => {
    if (!user) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest('/api/auth/biometrics', {
        method: 'PATCH',
        body: { enabled: !user.biometricsEnabled },
      });
      await refreshProfile();
      setStatusMsg(
        !user.biometricsEnabled
          ? 'Bloqueo biometrico activado para dispositivos iOS/Android.'
          : 'Bloqueo biometrico desactivado.',
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo actualizar biometria');
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) return;
    setErrorMsg(null);
    try {
      await deleteAccount(deletePassword);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo eliminar la cuenta');
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center">
        <View className="gap-1">
          <Text className="text-2xl font-bold text-slate-900">Perfil y Seguridad</Text>
          <Text className="text-sm text-slate-600">
            {user?.displayName} · {user?.email}
          </Text>
        </View>

        {statusMsg ? (
          <View className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <Text className="text-xs text-emerald-800">{statusMsg}</Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View className="rounded-xl bg-rose-50 border border-rose-200 p-3">
            <Text className="text-xs text-rose-700">{errorMsg}</Text>
          </View>
        ) : null}

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-sm font-semibold text-slate-800">Espacio en Pareja (SHARED)</Text>
          <View className="flex-row gap-2">
            <TextInput
              value={sharedName}
              onChangeText={setSharedName}
              placeholder="Nombre espacio compartido"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <Pressable
              onPress={() => void handleCreateShared()}
              className="rounded-xl bg-slate-900 px-4 justify-center"
            >
              <Text className="text-xs font-semibold text-white">Crear</Text>
            </Pressable>
          </View>

          {activeWorkspace?.type === 'SHARED' ? (
            <View className="gap-2 pt-2 border-t border-slate-100">
              <Text className="text-xs text-slate-600">Invitar miembro a {activeWorkspace.name}</Text>
              <View className="flex-row gap-2">
                <TextInput
                  value={inviteEmail}
                  onChangeText={setInviteEmail}
                  autoCapitalize="none"
                  placeholder="Email de tu pareja"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
                <Pressable
                  onPress={() => void handleInvite()}
                  className="rounded-xl bg-emerald-700 px-4 justify-center"
                >
                  <Text className="text-xs font-semibold text-white">Invitar</Text>
                </Pressable>
              </View>
              {generatedCode ? (
                <Text className="text-xs font-bold text-emerald-800">
                  Codigo generado (valido 72h): {generatedCode}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View className="flex-row gap-2 pt-2 border-t border-slate-100">
            <TextInput
              value={inviteCodeInput}
              onChangeText={setInviteCodeInput}
              autoCapitalize="characters"
              placeholder="Tengo un codigo de invitacion"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <Pressable
              onPress={() => void handleAcceptInvite()}
              className="rounded-xl bg-slate-800 px-4 justify-center"
            >
              <Text className="text-xs font-semibold text-white">Unirme</Text>
            </Pressable>
          </View>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Pressable
            onPress={() => void handleToggleBiometrics()}
            className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3"
          >
            <View>
              <Text className="text-sm font-semibold text-slate-800">Bloqueo biometrico</Text>
              <Text className="text-xs text-slate-500">Face ID / Huella al abrir en movil</Text>
            </View>
            <Text
              className={`text-xs font-bold ${
                user?.biometricsEnabled ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {user?.biometricsEnabled ? 'ACTIVO' : 'INACTIVO'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void logout()}
            className="items-center rounded-xl border border-slate-300 py-3"
          >
            <Text className="text-sm font-semibold text-slate-800">Cerrar sesion</Text>
          </Pressable>

          {!showDeleteConfirm ? (
            <Pressable
              onPress={() => setShowDeleteConfirm(true)}
              className="items-center rounded-xl py-2.5"
            >
              <Text className="text-xs font-semibold text-rose-700">Eliminar mi cuenta</Text>
            </Pressable>
          ) : (
            <View className="gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3">
              <Text className="text-xs font-semibold text-rose-900">
                Esta accion borra permanentemente tus credenciales, cuentas y datos personales.
              </Text>
              <TextInput
                value={deletePassword}
                onChangeText={setDeletePassword}
                secureTextEntry
                placeholder="Confirma tu contrasena actual"
                className="rounded-xl border border-rose-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
              <Pressable
                onPress={() => void handleDeleteAccount()}
                className="items-center rounded-xl bg-rose-700 py-2.5"
              >
                <Text className="text-xs font-semibold text-white">Confirmar eliminacion</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
