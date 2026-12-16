import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import type { WorkspaceInvitationDTO } from '@ahorroapp/shared';
import { WorkspaceBar } from '../../components/WorkspaceBar';
import { useAuth } from '../../context/AuthContext';
import { ApiClientError, apiRequest } from '../../lib/apiClient';

export default function ProfileTab() {
  const { user, activeWorkspace, refreshProfile, logout, deleteAccount } = useAuth();
  const [sharedName, setSharedName] = useState('Nosotros');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setGeneratedCode(null);
  }, [activeWorkspace?.id]);

  const handleCreateShared = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest('/api/workspaces/shared', {
        method: 'POST',
        body: { name: sharedName.trim() || 'Nosotros', baseCurrency: activeWorkspace?.baseCurrency ?? 'ARS' },
      });
      await refreshProfile();
      setStatusMsg('Espacio compartido creado. Ya podes seleccionarlo arriba.');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Error al crear espacio compartido');
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async () => {
    if (!activeWorkspace || !inviteEmail.trim()) return;
    setBusy(true);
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
      setStatusMsg('Invitacion enviada por email.');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo generar invitacion');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!inviteCodeInput.trim()) return;
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (!verifyCode.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: { token: verifyCode.trim() },
      });
      setVerifyCode('');
      await refreshProfile();
      setStatusMsg('Email verificado correctamente.');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Codigo de verificacion invalido');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest('/api/auth/resend-verification', { method: 'POST' });
      setStatusMsg('Reenviamos el codigo de verificacion a tu email.');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo reenviar el email');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || newPassword.length < 8) {
      setErrorMsg('Ingresa tu clave actual y una nueva de al menos 8 caracteres');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg('Contrasena actualizada.');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo cambiar la contrasena');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometrics = async () => {
    if (!user) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextEnabled = !user.biometricsEnabled;
      if (nextEnabled && Platform.OS !== 'web') {
        const [hasHw, enrolled] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
        ]);
        if (!hasHw || !enrolled) {
          setErrorMsg('Tu dispositivo no tiene biometria configurada');
          setBusy(false);
          return;
        }
      }

      await apiRequest('/api/auth/biometrics', {
        method: 'PATCH',
        body: { enabled: nextEnabled },
      });
      await refreshProfile();
      setStatusMsg(
        nextEnabled
          ? 'Bloqueo biometrico activado para dispositivos iOS/Android.'
          : 'Bloqueo biometrico desactivado.',
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo actualizar biometria');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteAccount(deletePassword);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'No se pudo eliminar la cuenta');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <ScrollView contentContainerClassName="px-5 py-6 gap-5 max-w-2xl w-full self-center">
        <View className="gap-1">
          <WorkspaceBar title="Perfil y Seguridad" />
          <Text className="text-sm text-slate-600">
            {user?.displayName} · {user?.email} ·{' '}
            {user?.emailVerified ? 'Email verificado' : 'Email pendiente de verificacion'}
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

        {user && !user.emailVerified ? (
          <View className="rounded-2xl border border-amber-300 bg-amber-50 p-4 gap-2.5">
            <Text className="text-sm font-bold text-amber-950">Verifica tu email</Text>
            <Text className="text-xs text-amber-900">
              Necesitas verificar tu email para aceptar invitaciones a espacios compartidos.
            </Text>
            <View className="flex-row gap-2">
              <TextInput
                value={verifyCode}
                onChangeText={setVerifyCode}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Codigo de verificacion"
                className="flex-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
              <Pressable
                disabled={busy}
                onPress={() => void handleVerifyEmail()}
                className="rounded-xl bg-amber-800 px-3.5 justify-center"
              >
                <Text className="text-xs font-semibold text-white">Verificar</Text>
              </Pressable>
            </View>
            <Pressable disabled={busy} onPress={() => void handleResendVerification()} className="self-start">
              <Text className="text-xs font-semibold text-amber-950 underline">Reenviar codigo</Text>
            </Pressable>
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
              disabled={busy}
              onPress={() => void handleCreateShared()}
              className="rounded-xl bg-slate-900 px-4 justify-center"
            >
              <Text className="text-xs font-semibold text-white">Crear</Text>
            </Pressable>
          </View>

          {activeWorkspace?.type === 'SHARED' && activeWorkspace.role === 'OWNER' ? (
            <View className="gap-2 pt-2 border-t border-slate-100">
              <Text className="text-xs text-slate-600">Invitar miembro a {activeWorkspace.name}</Text>
              <View className="flex-row gap-2">
                <TextInput
                  value={inviteEmail}
                  onChangeText={setInviteEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Email de tu pareja"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
                <Pressable
                  disabled={busy}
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
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Tengo un codigo de invitacion"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <Pressable
              disabled={busy}
              onPress={() => void handleAcceptInvite()}
              className="rounded-xl bg-slate-800 px-4 justify-center"
            >
              <Text className="text-xs font-semibold text-white">Unirme</Text>
            </Pressable>
          </View>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Text className="text-sm font-semibold text-slate-800">Cambiar contrasena</Text>
          <TextInput
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            autoCorrect={false}
            textContentType="password"
            placeholder="Contrasena actual"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            autoCorrect={false}
            textContentType="newPassword"
            placeholder="Nueva contrasena (min 8 caracteres)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <Pressable
            disabled={busy}
            onPress={() => void handleChangePassword()}
            className="items-center rounded-xl bg-slate-900 py-2.5"
          >
            <Text className="text-xs font-semibold text-white">Actualizar contrasena</Text>
          </Pressable>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 gap-3">
          <Pressable
            disabled={busy}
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
            disabled={busy}
            onPress={() => void logout()}
            className="items-center rounded-xl border border-slate-300 py-3"
          >
            <Text className="text-sm font-semibold text-slate-800">Cerrar sesion</Text>
          </Pressable>

          {!showDeleteConfirm ? (
            <Pressable
              disabled={busy}
              onPress={() => setShowDeleteConfirm(true)}
              className="items-center rounded-xl py-2.5"
            >
              <Text className="text-xs font-semibold text-rose-700">Eliminar mi cuenta</Text>
            </Pressable>
          ) : (
            <View className="gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3">
              <Text className="text-xs font-semibold text-rose-900">
                Esta accion borra permanentemente tus credenciales y cuentas personales.
              </Text>
              <TextInput
                value={deletePassword}
                onChangeText={setDeletePassword}
                secureTextEntry
                autoCorrect={false}
                textContentType="password"
                placeholder="Confirma tu contrasena actual"
                className="rounded-xl border border-rose-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
              <View className="flex-row gap-2">
                <Pressable
                  disabled={busy}
                  onPress={() => {
                    setShowDeleteConfirm(false);
                    setDeletePassword('');
                  }}
                  className="flex-1 items-center rounded-xl border border-slate-300 bg-white py-2.5"
                >
                  <Text className="text-xs font-semibold text-slate-700">Cancelar</Text>
                </Pressable>
                <Pressable
                  disabled={busy}
                  onPress={() => void handleDeleteAccount()}
                  className="flex-1 items-center rounded-xl bg-rose-700 py-2.5"
                >
                  <Text className="text-xs font-semibold text-white">Confirmar eliminacion</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
