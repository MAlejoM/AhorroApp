import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiClientError } from './apiClient';

export interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useApi<T>(fetcher: (signal: AbortSignal) => Promise<T>): UseApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  const activeControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  fetcherRef.current = fetcher;

  const execute = useCallback(async () => {
    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const result = await fetcherRef.current(controller.signal);
      if (mountedRef.current && !controller.signal.aborted) {
        setData(result);
      }
    } catch (err) {
      if (mountedRef.current && !controller.signal.aborted) {
        if (err instanceof ApiClientError) {
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Error inesperado');
        }
      }
    } finally {
      if (mountedRef.current && !controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void execute();

    return () => {
      mountedRef.current = false;
      activeControllerRef.current?.abort();
    };
  }, [execute]);

  return { data, loading, error, refetch: execute };
}
