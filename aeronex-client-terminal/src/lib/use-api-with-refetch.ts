"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api-client";

/**
 * Enhanced useApi hook with external refetch capability.
 * Allows components to manually trigger refetch via window events.
 */
export function useApiWithRefetch<T>(path: string | null, opts?: { tenantId?: string; refreshKey?: string; pollMs?: number }) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const version = useRef(0);
  const [refreshCounter, setRefreshCounter] = useState(0);

  useEffect(() => {
    if (path === null) { setData(null); setLoading(false); return; }
    const v = ++version.current;
    const ctrl = new AbortController();
    setLoading(true); setError(null);

    api<T>(path, { signal: ctrl.signal, tenantId: opts?.tenantId })
      .then((res) => { if (version.current === v) { setData(res); setLoading(false); } })
      .catch((e) => {
        if (version.current !== v) return;
        if (e instanceof ApiError) setError(e);
        setLoading(false);
      });

    return () => ctrl.abort();
  }, [path, opts?.tenantId, refreshCounter]);

  // Listen for external refetch events
  useEffect(() => {
    const refreshKey = opts?.refreshKey;
    if (!refreshKey) return;
    const onRefresh = () => setRefreshCounter((c) => c + 1);
    window.addEventListener(refreshKey, onRefresh as EventListener);
    return () => window.removeEventListener(refreshKey, onRefresh as EventListener);
  }, [opts?.refreshKey]);

  // Optional polling interval for server-originated data (e.g. transactions, notices)
  useEffect(() => {
    const ms = opts?.pollMs;
    if (!ms || ms <= 0 || path === null) return;
    const t = setInterval(() => setRefreshCounter((c) => c + 1), ms);
    return () => clearInterval(t);
  }, [opts?.pollMs, path]);

  return { data, error, loading, refetch: () => setRefreshCounter((c) => c + 1) };
}
