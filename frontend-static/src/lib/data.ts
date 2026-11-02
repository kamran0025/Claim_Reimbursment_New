import { useCallback, useEffect, useRef, useState } from 'react';

export type DataKey = readonly unknown[];

type Listener = (prefix: DataKey) => void;

const listeners = new Set<Listener>();

function matchesPrefix(key: DataKey, prefix: DataKey) {
  return prefix.every((part, i) => JSON.stringify(part) === JSON.stringify(key[i]));
}

/** Refetches every mounted `useFetch` whose key starts with `prefix`. */
export function invalidate(...prefixes: DataKey[]) {
  for (const prefix of prefixes) {
    for (const listener of listeners) listener(prefix);
  }
}

interface FetchState<T> {
  hash: string;
  data: T | undefined;
  error: unknown;
  isError: boolean;
}

/**
 * Loads data on mount and whenever `key` changes. There is no cache: every
 * mount fetches fresh, and `invalidate()` refetches whatever is on screen.
 */
export function useFetch<T>(key: DataKey, fetcher: () => Promise<T>, { enabled = true }: { enabled?: boolean } = {}) {
  const hash = JSON.stringify(key);
  const [state, setState] = useState<FetchState<T>>({ hash, data: undefined, error: null, isError: false });
  const fetcherRef = useRef(fetcher);
  const requestId = useRef(0);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const refetch = useCallback(() => {
    const id = ++requestId.current;
    fetcherRef.current().then(
      (data) => {
        if (id === requestId.current) setState({ hash, data, error: null, isError: false });
      },
      (error: unknown) => {
        if (id === requestId.current) {
          setState((prev) => ({ hash, data: prev.hash === hash ? prev.data : undefined, error, isError: true }));
        }
      },
    );
  }, [hash]);

  useEffect(() => {
    if (!enabled) return;
    refetch();
    const key = JSON.parse(hash) as DataKey;
    const listener: Listener = (prefix) => {
      if (matchesPrefix(key, prefix)) refetch();
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [enabled, hash, refetch]);

  const current = state.hash === hash;
  const data = current ? state.data : undefined;
  const isError = current && state.isError;
  return {
    data,
    error: isError ? state.error : null,
    isError,
    isLoading: enabled && data === undefined && !isError,
    refetch,
  };
}

/** Wraps an async write with pending/error state and an optional success hook. */
export function useAction<TInput = void, TResult = unknown>(
  action: (input: TInput) => Promise<TResult>,
  onSuccess?: (result: TResult) => void,
) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const actionRef = useRef(action);
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    actionRef.current = action;
    onSuccessRef.current = onSuccess;
  });

  const run = useCallback(async (input: TInput) => {
    setIsPending(true);
    setError(null);
    try {
      const result = await actionRef.current(input);
      onSuccessRef.current?.(result);
      return result;
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setIsPending(false);
    }
  }, []);

  const reset = useCallback(() => setError(null), []);

  return { run, isPending, isError: error != null, error, reset };
}
