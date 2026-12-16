import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import type {
  AuthResponseDTO,
  LoginInput,
  RegisterInput,
  UserProfileDTO,
  WorkspaceSummaryDTO,
} from '@ahorroapp/shared';
import { ApiClientError, apiRequest, setSessionExpiredHandler } from '../lib/apiClient';
import { tokenStore } from '../storage/tokenStore';

interface AuthContextValue {
  user: UserProfileDTO | null;
  workspaces: WorkspaceSummaryDTO[];
  activeWorkspace: WorkspaceSummaryDTO | null;
  loadingSession: boolean;
  biometricLocked: boolean;
  selectWorkspace: (workspaceId: string) => void;
  refreshProfile: () => Promise<void>;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  unlockWithBiometrics: () => Promise<boolean>;
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileDTO | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummaryDTO[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [biometricLocked, setBiometricLocked] = useState(false);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const clearLocalState = useCallback(() => {
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
    setBiometricLocked(false);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearLocalState();
    });
    return () => setSessionExpiredHandler(null);
  }, [clearLocalState]);

  const applySession = useCallback(async (auth: AuthResponseDTO, lockBiometrics = false) => {
    await Promise.all([
      tokenStore.setAccessToken(auth.accessToken),
      tokenStore.setRefreshToken(auth.refreshToken),
    ]);
    setBiometricLocked(lockBiometrics);
    setUser(auth.user);
    setWorkspaces(auth.workspaces);
    setActiveWorkspaceId((prev) =>
      prev && auth.workspaces.some((w) => w.id === prev) ? prev : (auth.workspaces[0]?.id ?? null),
    );
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await apiRequest<{
      user: UserProfileDTO;
      workspaces: WorkspaceSummaryDTO[];
    }>('/api/auth/me');
    setUser(profile.user);
    setWorkspaces(profile.workspaces);
    setActiveWorkspaceId((prev) =>
      prev && profile.workspaces.some((w) => w.id === prev)
        ? prev
        : (profile.workspaces[0]?.id ?? null),
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const isWeb = Platform.OS === 'web';
        const refreshToken = isWeb ? null : await tokenStore.getRefreshToken();
        if (!isWeb && !refreshToken) return;

        const auth = await apiRequest<AuthResponseDTO>('/api/auth/refresh', {
          method: 'POST',
          body: isWeb ? {} : { refreshToken },
          skipAuthRefresh: true,
        });
        if (!cancelled) {
          const shouldLock = !isWeb && auth.user.biometricsEnabled;
          await applySession(auth, shouldLock);
        }
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          await tokenStore.clear();
        }
      } finally {
        if (!cancelled) {
          setLoadingSession(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applySession]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if ((prev === 'background' || prev === 'inactive') && nextState === 'active') {
        if (user?.biometricsEnabled) {
          setBiometricLocked(true);
        }
      }
    });
    return () => sub.remove();
  }, [user?.biometricsEnabled]);

  const login = useCallback(
    async (input: LoginInput) => {
      const auth = await apiRequest<AuthResponseDTO>('/api/auth/login', {
        method: 'POST',
        body: { ...input, deviceLabel: Platform.OS },
        skipAuthRefresh: true,
      });
      await applySession(auth, false);
    },
    [applySession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const auth = await apiRequest<AuthResponseDTO>('/api/auth/register', {
        method: 'POST',
        body: input,
        skipAuthRefresh: true,
      });
      await applySession(auth, false);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    const isWeb = Platform.OS === 'web';
    const refreshToken = isWeb ? null : await tokenStore.getRefreshToken();
    if (isWeb || refreshToken) {
      await apiRequest<void>('/api/auth/logout', {
        method: 'POST',
        body: isWeb ? {} : { refreshToken },
        skipAuthRefresh: true,
      }).catch(() => {});
    }
    await tokenStore.clear();
    clearLocalState();
  }, [clearLocalState]);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') {
      setBiometricLocked(false);
      return true;
    }
    const [hasHardware, isEnrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    if (!hasHardware || !isEnrolled) {
      setBiometricLocked(false);
      return true;
    }
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Desbloquea AhorroApp',
      cancelLabel: 'Cancelar',
    });
    if (res.success) {
      setBiometricLocked(false);
      return true;
    }
    return false;
  }, []);

  const deleteAccount = useCallback(
    async (password: string) => {
      await apiRequest<void>('/api/account/delete', {
        method: 'POST',
        body: { password },
      });
      await tokenStore.clear();
      clearLocalState();
    },
    [clearLocalState],
  );

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        loadingSession,
        biometricLocked,
        selectWorkspace: setActiveWorkspaceId,
        refreshProfile,
        login,
        register,
        logout,
        unlockWithBiometrics,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
