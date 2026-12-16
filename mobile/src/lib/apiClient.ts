import { Platform } from 'react-native';
import type { AuthResponseDTO } from '@ahorroapp/shared';
import { tokenStore } from '../storage/tokenStore';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, message: string, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  skipAuthRefresh?: boolean;
}

const DEFAULT_API_URL = 'http://localhost:3001';
const REFRESH_TIMEOUT_MS = 10_000;
let inflightRefresh: Promise<string | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const baseUrl = (configured && configured.length > 0 ? configured : DEFAULT_API_URL).replace(/\/+$/, '');
  const appEnv = process.env.EXPO_PUBLIC_APP_ENV;
  if (appEnv === 'production' && !baseUrl.startsWith('https://')) {
    throw new ApiClientError(0, 'EXPO_PUBLIC_API_URL debe usar HTTPS en produccion', 'INSECURE_API_URL');
  }
  return baseUrl;
}

function buildClientHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    Accept: 'application/json',
    'x-client-platform': Platform.OS === 'web' ? 'web' : 'native',
    ...extra,
  };
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);

    try {
      const isWeb = Platform.OS === 'web';
      const refreshToken = isWeb ? null : await tokenStore.getRefreshToken();
      if (!isWeb && !refreshToken) {
        return null;
      }

      const response = await fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
        method: 'POST',
        headers: buildClientHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(isWeb ? {} : { refreshToken }),
        credentials: isWeb ? 'include' : 'same-origin',
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          await tokenStore.clear();
          onSessionExpired?.();
        }
        return null;
      }

      const data = (await response.json()) as AuthResponseDTO;
      await Promise.all([
        tokenStore.setAccessToken(data.accessToken),
        tokenStore.setRefreshToken(data.refreshToken),
      ]);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 12000;
  const controller = new AbortController();
  const externalSignal = options.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const isWeb = Platform.OS === 'web';

    const executeFetch = async (overrideToken?: string): Promise<Response> => {
      const token = overrideToken ?? (await tokenStore.getAccessToken());
      const headers = buildClientHeaders();
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      return fetch(`${getApiBaseUrl()}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        credentials: isWeb ? 'include' : 'same-origin',
        signal: controller.signal,
      });
    };

    let response = await executeFetch();

    if (response.status === 401 && !options.skipAuthRefresh && !path.startsWith('/api/auth/')) {
      const newToken = await tryRefreshAccessToken();
      if (newToken) {
        response = await executeFetch(newToken);
      }
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get('content-type') ?? '';
    const rawText = await response.text();
    const isJson = contentType.includes('application/json');
    let payload: unknown = rawText;

    if (isJson && rawText.trim().length > 0) {
      try {
        payload = JSON.parse(rawText);
      } catch {
        throw new ApiClientError(response.status, 'Respuesta JSON invalida del servidor', 'INVALID_JSON');
      }
    }

    if (!response.ok) {
      if (isJson && payload && typeof payload === 'object' && 'error' in payload) {
        const errObj = (payload as { error?: { message?: string; code?: string } }).error;
        throw new ApiClientError(
          response.status,
          errObj?.message ?? 'Error en la solicitud',
          errObj?.code ?? 'API_ERROR',
        );
      }
      throw new ApiClientError(response.status, `Error HTTP ${response.status}`, 'HTTP_ERROR');
    }

    return payload as T;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiClientError(0, 'Tiempo de espera agotado o solicitud cancelada', 'REQUEST_ABORTED');
    }
    throw new ApiClientError(
      0,
      err instanceof Error ? err.message : 'No se pudo conectar con el servidor',
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
