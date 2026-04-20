/**
 * AeroNex API client — shared across all three portals.
 * All /api/* calls are proxied to the backend via Next.js rewrites (see next.config.ts),
 * so API_URL defaults to "" (same-origin). Set NEXT_PUBLIC_API_URL only if you need
 * direct cross-origin access (not recommended for browser use).
 */

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API ${status}`);
    this.status = status;
    this.body = body;
  }
}

type Opts = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  tenantId?: string;        // INFRAOS only — pins cross-tenant requests
  signal?: AbortSignal;
  headers?: Record<string, string>;
};

/** Read the csrf-token cookie value from document.cookies */
export function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]+)/);
  return match?.[1] ?? null;
}

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const url = `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const method = opts.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...opts.headers,
  };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.tenantId) headers["X-Tenant-Id"] = opts.tenantId;
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "1") headers["X-Demo-Realm"] = "CLIENT";

  // Attach CSRF token on state-changing requests
  if (method !== "GET") {
    const csrf = getCsrfToken();
    if (csrf) headers["x-csrf-token"] = csrf;
  }

  const res = await fetch(url, {
    method,
    credentials: "include",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
    cache: "no-store",
  });

  const text = await res.text();
  const data = text ? safeJson(text) : null;

  if (!res.ok) {
    throw new ApiError(res.status, data, (data as { error?: string } | null)?.error);
  }
  return data as T;
}

function safeJson(t: string): unknown {
  try { return JSON.parse(t); } catch { return t; }
}

/** Convenience shortcuts */
export const apiGet   = <T,>(p: string, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "GET" });
export const apiPost  = <T,>(p: string, body: unknown, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "POST", body });
export const apiPatch  = <T,>(p: string, body: unknown, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "PATCH", body });
export const apiDelete = <T,>(p: string, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "DELETE" });

/** Login via NextAuth credentials endpoint on the API. Sets the session cookie. */
export async function apiLogin(email: string, password: string, realm?: string, totpCode?: string) {
  const form = new URLSearchParams();
  form.set("email", email);
  form.set("password", password);
  if (realm) form.set("realm", realm);
  if (totpCode) form.set("totpCode", totpCode);
  form.set("redirect", "false");
  form.set("json", "true");

  const csrfRes = await fetch(`${API_URL}/api/auth/csrf`, { credentials: "include" });
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  form.set("csrfToken", csrfToken);

  // Submit credentials. In browsers, redirect: "manual" causes an opaque redirect
  // response (status 0, no headers) regardless of success or failure, so we cannot
  // rely on the response itself to detect the outcome. The session cookie is still
  // set correctly by the browser from the redirect response headers.
  await fetch(`${API_URL}/api/auth/callback/credentials`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    redirect: "manual",
  });

  // Verify success by checking whether a valid session was established.
  const meRes = await fetch(`${API_URL}/api/me`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!meRes.ok) {
    throw new ApiError(401, null, "Login failed: invalid credentials");
  }
  return true;
}

export async function apiLogout() {
  const csrfRes = await fetch(`${API_URL}/api/auth/csrf`, { credentials: "include" });
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

  await fetch(`${API_URL}/api/auth/signout`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken }).toString(),
    redirect: "manual",
  });
}
