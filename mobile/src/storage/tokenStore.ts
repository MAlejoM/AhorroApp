import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'ahorroapp_access_token';
const REFRESH_TOKEN_KEY = 'ahorroapp_refresh_token';

// En Web mantenemos tokens solo en memoria de sesion para evitar exposicion en localStorage
let webMemoryAccessToken: string | null = null;
let webMemoryRefreshToken: string | null = null;

export const tokenStore = {
  async getAccessToken(): Promise<string | null> {
    if (Platform.OS === 'web') {
      return webMemoryAccessToken;
    }
    return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  },

  async setAccessToken(token: string): Promise<void> {
    if (Platform.OS === 'web') {
      webMemoryAccessToken = token;
      return;
    }
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
  },

  async getRefreshToken(): Promise<string | null> {
    if (Platform.OS === 'web') {
      return webMemoryRefreshToken;
    }
    return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },

  async setRefreshToken(token: string): Promise<void> {
    if (Platform.OS === 'web') {
      webMemoryRefreshToken = token;
      return;
    }
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
  },

  async clear(): Promise<void> {
    if (Platform.OS === 'web') {
      webMemoryAccessToken = null;
      webMemoryRefreshToken = null;
      return;
    }
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
  },
};
