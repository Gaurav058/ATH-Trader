/**
 * AeroNex Mobile — API Client
 *
 * Ported from aeronex-client-terminal/src/lib/api-client.ts with mobile-specific
 * changes:
 *   1. Token sent via Authorization Bearer header instead of cookie. Mobile
 *      doesn't use HttpOnly cookies — we store the JWT in Keychain/Keystore via
 *      expo-secure-store and attach it explicitly.
 *   2. CSRF token: not required for Bearer auth (CSRF is a cookie-session concern).
 *      The server-side middleware will accept Bearer-authed requests without csrf.
 *   3. Base URL is configured via EXPO_PUBLIC_API_URL env at build time
 *      (see eas.json profiles).
 *   4. Errors map to ApiError class with same shape as web for shared decoding.
 *
 * Wire shape with the backend is otherwise identical to web. Same endpoints,
 * same response shapes, same error codes.
 */
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ??
  (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ??
  "https://api.aeronexsoftsolutions.com";

export const SESSION_TOKEN_KEY = "aeronex.session.token";
export const REFRESH_TOKEN_KEY = "aeronex.session.refresh";
export const TENANT_ID_KEY = "aeronex.session.tenantId";

export class ApiError extends Error {
  status: number;
  body: unknown;
  payload?: unknown;
  /** Machine-readable error code from backend (e.g. GATE_KYC_REQUIRED, STALE_QUOTE). */
  code?: string;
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
  method?: "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
  body?: unknown;
  tenantId?: string;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** If true, skip auth header — for /api/auth/login, etc. */
  skipAuth?: boolean;
};

async function getStoredToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const url = `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const method = opts.method ?? "GET";

  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Client-Platform": "mobile",
    "X-Client-Version": Constants.expoConfig?.version ?? "0.0.0",
    ...opts.headers,
  };

  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.tenantId) headers["X-Tenant-Id"] = opts.tenantId;

  if (!opts.skipAuth) {
    const token = await getStoredToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });

  const text = await res.text();
  const data = text ? safeJson(text) : null;

  if (!res.ok) {
    throw new ApiError(res.status, data, (data as { error?: string } | null)?.error);
  }
  return data as T;
}

function safeJson(t: string): unknown {
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
}

export const apiGet = <T,>(p: string, o?: Omit<Opts, "method" | "body">) =>
  api<T>(p, { ...o, method: "GET" });
export const apiPost = <T,>(p: string, body: unknown, o?: Omit<Opts, "method" | "body">) =>
  api<T>(p, { ...o, method: "POST", body });
export const apiPatch = <T,>(p: string, body: unknown, o?: Omit<Opts, "method" | "body">) =>
  api<T>(p, { ...o, method: "PATCH", body });
export const apiDelete = <T,>(p: string, o?: Omit<Opts, "method" | "body">) =>
  api<T>(p, { ...o, method: "DELETE" });

/**
 * Realm pre-flight — call BEFORE password to look up tenant + branding.
 * Returns 200 with realm info for any active email, 404 for unknown.
 *
 * Server route to be added (see ARCHITECTURE.md section 6):
 *   POST /api/auth/lookup-realm
 *   body { email }
 *   returns { realm: "CLIENT"|"BROKER"|"INFRAOS", tenantId, brandingHints, requires2FA }
 */
export type LookupRealmResp = {
  realm: "CLIENT" | "BROKER" | "INFRAOS";
  tenantId: string;
  tenantName: string;
  brandingHints: {
    brandPrimary?: string;
    logoUrl?: string;
  } | null;
  requires2FA: boolean;
};

export function lookupRealm(email: string) {
  return apiPost<LookupRealmResp>("/api/auth/lookup-realm", { email }, { skipAuth: true });
}

/**
 * Login with email + password (+ optional TOTP).
 * Returns a session token to be stored in Keychain via expo-secure-store.
 */
export type LoginResp = {
  token: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    realm: "CLIENT" | "BROKER" | "INFRAOS";
    role: string;
    tenantId: string;
    name: string | null;
    twoFactorEnabled: boolean;
  };
  tenant: {
    id: string;
    name: string;
    brandingHints: unknown;
  };
};

export function loginWithPassword(email: string, password: string, totpCode?: string) {
  return apiPost<LoginResp>(
    "/api/auth/login-mobile",
    { email, password, totpCode },
    { skipAuth: true },
  );
}

export async function persistSession(resp: LoginResp): Promise<void> {
  await SecureStore.setItemAsync(SESSION_TOKEN_KEY, resp.token);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, resp.refreshToken);
  await SecureStore.setItemAsync(TENANT_ID_KEY, resp.user.tenantId);
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_TOKEN_KEY);
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  await SecureStore.deleteItemAsync(TENANT_ID_KEY);
}

export async function logout(): Promise<void> {
  try {
    await apiPost("/api/auth/logout-mobile", {});
  } catch {
    // ignore — clearing local state is the source of truth
  }
  await clearSession();
}
