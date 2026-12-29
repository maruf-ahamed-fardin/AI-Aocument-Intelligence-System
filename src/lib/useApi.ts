"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "./api";

interface State<T> {
  key: string | null;
  data?: T;
  error?: string;
}

export interface ApiState<T> {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  reload: () => void;
  setData: (data: T) => void;
}

// Module-level SWR cache and in-flight request deduplication.
const responseCache = new Map<string, { data: unknown; ts: number }>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function clearApiCache(): void {
  responseCache.clear();
  inFlightRequests.clear();
}

function fetchDeduped<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = fetcher()
    .then((data) => {
      responseCache.set(key, { data, ts: Date.now() });
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
}

/**
 * Fetches data for `key` (null = don't fetch) with instant SWR caching and request deduplication.
 * Refetches when `key` changes or `reload()` is called, and every `pollMs` ms while polling is on.
 */
export function useApi<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  pollMs: number | false = false,
  initialData?: T,
): ApiState<T> {
  const [state, setState] = useState<State<T>>(() => {
    if (key !== null && initialData !== undefined) {
      if (typeof window !== "undefined") {
        responseCache.set(key, { data: initialData, ts: Date.now() });
      }
      return { key, data: initialData };
    }
    if (typeof window !== "undefined" && key !== null && responseCache.has(key)) {
      return { key, data: responseCache.get(key)?.data as T };
    }
    return { key: null };
  });
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  // Initial load / background revalidation when the key or tick changes.
  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    fetchDeduped(key, () => fetcherRef.current()).then(
      (data) => {
        if (!cancelled) setState({ key, data });
      },
      (e: unknown) => {
        if (!cancelled) {
          const cached = responseCache.get(key)?.data as T | undefined;
          setState((s) => ({
            key,
            data: s.key === key && s.data !== undefined ? s.data : cached,
            error: errorMessage(e),
          }));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, tick]);

  // Background polling.
  useEffect(() => {
    if (key === null || !pollMs) return;
    let cancelled = false;
    let busy = false;
    const id = setInterval(() => {
      if (busy) return;
      busy = true;
      fetchDeduped(key, () => fetcherRef.current())
        .then(
          (data) => {
            if (!cancelled) setState({ key, data });
          },
          (e: unknown) => {
            if (!cancelled) setState((s) => ({ ...s, key, error: errorMessage(e) }));
          },
        )
        .finally(() => {
          busy = false;
        });
    }, pollMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [key, pollMs]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback(
    (data: T) => {
      if (key !== null) responseCache.set(key, { data, ts: Date.now() });
      setState((s) => ({ ...s, key: key ?? s.key, data, error: undefined }));
    },
    [key],
  );

  const cachedForKey =
    typeof window !== "undefined" && key !== null
      ? (responseCache.get(key)?.data as T | undefined)
      : undefined;
  const current = state.key === key ? state : undefined;
  const data = current?.data ?? cachedForKey ?? (tick === 0 ? initialData : undefined);
  const error = current?.error;
  return {
    data,
    error,
    loading: key !== null && data === undefined && !error,
    reload,
    setData,
  };
}

/** Calls `callback` every `ms` milliseconds while `ms` is a number (pass false/null to stop). */
export function useInterval(callback: () => void, ms: number | false | null): void {
  const ref = useRef(callback);
  useEffect(() => {
    ref.current = callback;
  });
  useEffect(() => {
    if (!ms) return;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}
