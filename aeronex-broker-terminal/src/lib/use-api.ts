"use client";

/**
 * Thin useApi hook — demonstrates the pattern for wiring pages to the API.
 * Replace mock arrays in pages with `const { data } = useApi<Tenant[]>("/api/tenants")`.
 */

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api-client";

export function useApi<T>(path: string | null, opts?: { tenantId?: string }) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const version = useRef(0);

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
  }, [path, opts?.tenantId]);

  return { data, error, loading };
}
