import { useCallback, useState } from 'react';
import { ApiClientError } from './apiClient';

export function useMutation<TInput, TOutput>(mutator: (input: TInput) => Promise<TOutput>) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (input: TInput): Promise<TOutput | null> => {
      setLoading(true);
      setError(null);
      try {
        return await mutator(input);
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Error inesperado');
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [mutator],
  );

  return { mutate, loading, error, clearError: () => setError(null) };
}
