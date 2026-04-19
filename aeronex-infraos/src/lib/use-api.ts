"use client";

/**
 * Thin useApi hook — demonstrates the pattern for wiring pages to the API.
 * Replace mock arrays in pages with `const { data } = useApi<Tenant[]>("/api/tenants")`.
 *
 * Automatically reads the current environment from ShellContext and sends it
 * as an X-Environment header so the backend filters data by PROD / STAGE / DEV.
 */

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api-client";
import { ShellEnvContext } from "./shell-env";

export function useApi<T>(path: string | null, opts?: { tenantId?: string; environment?: string }) {
  const shellEnv = useContext(ShellEnvContext);
  // Prefer explicit opt, then shell context, then undefined (no filter)
  const env = opts?.environment ?? shellEnv ?? undefined;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const version = useRef(0);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (path === null) { setData(null); setLoading(false); return; }
    const v = ++version.current;
    const ctrl = new AbortController();
    setLoading(true); setError(null);

    api<T>(path, { signal: ctrl.signal, tenantId: opts?.tenantId, environment: env })
      .then((res) => { if (version.current === v) { setData(res); setLoading(false); } })
      .catch((e) => {
        if (version.current !== v) return;
        if (e instanceof ApiError) setError(e);
        setLoading(false);
      });

    return () => ctrl.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, opts?.tenantId, env, tick]);

  return { data, error, loading, refresh };
}
