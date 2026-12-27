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

/**
 * Fetches data for `key` (null = don't fetch). Refetches when `key` changes or `reload()` is called,
 * and every `pollMs` milliseconds while `pollMs` is a number. Data from a previous key is not shown.
 */
export function useApi<T>(key: string | null, fetcher: () => Promise<T>, pollMs: number | false = false): ApiState<T> {
  const [state, setState] = useState<State<T>>({ key: null });
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  // Initial load / reload when the key changes.
  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    fetcherRef.current().then(
      (data) => {
        if (!cancelled) setState({ key, data });
      },
      (e: unknown) => {
        if (!cancelled) setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: errorMessage(e) }));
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
    let inFlight = false;
    const id = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      fetcherRef.current().then(
        (data) => {
          if (!cancelled) setState({ key, data });
        },
        (e: unknown) => {
          if (!cancelled) setState((s) => ({ ...s, key, error: errorMessage(e) }));
        },
      ).finally(() => {
        inFlight = false;
      });
    }, pollMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [key, pollMs]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((data: T) => setState((s) => ({ ...s, data, error: undefined })), []);

  const current = state.key === key ? state : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: key !== null && !current?.data && !current?.error,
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
