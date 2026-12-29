/**
 * AVORA CAPITAL API client — shared across all three portals.
 * All /api/* calls are proxied to the backend via Next.js rewrites (see next.config.ts),
 * so API_URL defaults to "" (same-origin). Set NEXT_PUBLIC_API_URL only if you need
 * direct cross-origin access (not recommended for browser use).
 */

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";

function localApiOrigin() {
  if (typeof window === "undefined") return "";
  return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname) ? "http://localhost:4103" : "";
}

function authApiUrl() {
  return API_URL || localApiOrigin();
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  /** G1 (Phase 2D) — machine-readable error code surfaced by the backend
   *  (e.g. "GATE_KYC_REQUIRED", "STALE_QUOTE", "RATE_LIMITED"). Optional —
   *  legacy endpoints that only return { error } will have this undefined.
   */
  code?: string;
  /** G1 (Phase 2D) — raw body for callers that need detail.* fields like
   *  retryAfterSec or detail.allowed. Same value as `body`, kept as an
   *  ergonomic alias.
   */
  payload?: unknown;
  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API ${status}`);
    this.status = status;
    this.body = body;
    this.payload = body;
    const b = body as { code?: string } | null;
    if (b && typeof b.code === "string") this.code = b.code;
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

/**
 * Fetch a NextAuth CSRF token with a diagnostic-friendly error surface.
 * When the API is unreachable, returns HTML (stale .next cache, crashed
 * server, missing rewrite), or returns malformed JSON, we surface a clean
 * ApiError instead of a cryptic "Unexpected token '<'" JSON parse failure.
 */
async function fetchCsrfTokenSafe(base: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${base}/api/auth/csrf`, { credentials: "include" });
  } catch {
    throw new ApiError(0, null, "AVORA CAPITAL API is unreachable. Make sure aeronex-api is running on port 4103.");
  }
  if (!res.ok) {
    throw new ApiError(res.status, null, `AVORA CAPITAL API returned ${res.status} on /api/auth/csrf — check the aeronex-api server logs.`);
  }
  const ct = (res.headers.get("content-type") ?? "").toLowerCase();
  if (!ct.includes("application/json")) {
    throw new ApiError(res.status, null, "AVORA CAPITAL API returned an unexpected response (not JSON). The API may be crashed or its build cache is stale. Try: stop aeronex-api, `rm -rf aeronex-api/.next`, restart.");
  }
  try {
    const data = (await res.json()) as { csrfToken?: string };
    if (!data.csrfToken) throw new Error("missing csrfToken");
    return data.csrfToken;
  } catch {
    throw new ApiError(res.status, null, "AVORA CAPITAL API returned a malformed CSRF response.");
  }
}

/** Convenience shortcuts */
export const apiGet   = <T,>(p: string, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "GET" });
export const apiPost  = <T,>(p: string, body: unknown, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "POST", body });
export const apiPatch  = <T,>(p: string, body: unknown, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "PATCH", body });
export const apiDelete = <T,>(p: string, o?: Omit<Opts, "method" | "body">) => api<T>(p, { ...o, method: "DELETE" });

/** Login via NextAuth credentials endpoint on the API. Sets the session cookie. */
export async function apiLogin(email: string, password: string, realm?: string, totpCode?: string) {
  const authBase = authApiUrl();
  const form = new URLSearchParams();
  form.set("email", email);
  form.set("password", password);
  if (realm) form.set("realm", realm);
  if (totpCode) form.set("totpCode", totpCode);
  form.set("redirect", "false");
  form.set("json", "true");

  const csrfToken = await fetchCsrfTokenSafe(authBase);
  form.set("csrfToken", csrfToken);

  // Issue the credentials POST. NextAuth v5 responds with a 302 redirect which,
  // combined with `redirect: "manual"`, produces an opaque response (status=0,
  // no readable headers) on cross-origin requests — so we cannot reliably parse
  // success/failure from this response. The cookie is the source of truth, and
  // we verify auth state via /api/me below.
  await fetch(`${authBase}/api/auth/callback/credentials`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    redirect: "manual",
  }).catch(() => {
    // Network errors fall through to the /api/me check, which will throw
    // a clean ApiError if the session cookie was never set.
  });

  // Authoritative verification — /api/me returns 200 + user payload on
  // success, 401/403 on failure. This makes failed logins surface a real
  // error instead of silently appearing to succeed.
  const verifyRes = await fetch(`${authBase}/api/me`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!verifyRes.ok) {
    throw new ApiError(
      verifyRes.status || 401,
      null,
      verifyRes.status === 401 || verifyRes.status === 403
        ? "Login failed: invalid credentials"
        : `Login verification failed (${verifyRes.status})`,
    );
  }
  return true;
}

export async function apiLogout() {
  const authBase = authApiUrl();
  const csrfToken = await fetchCsrfTokenSafe(authBase);

  await fetch(`${authBase}/api/auth/signout`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken }).toString(),
    redirect: "manual",
  });
}