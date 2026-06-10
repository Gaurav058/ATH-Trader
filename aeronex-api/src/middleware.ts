import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { resolveTenantFromHost, RESOLVED_TENANT_HEADER } from "@/lib/subdomain-tenant";

// ─── CORS Origins ────────────────────────────────────────────────
const defaultAllowedOrigins = new Set([
  "http://localhost:4100",
  "http://localhost:4101",
  "http://localhost:4102",
  "http://localhost:4111",
  "http://127.0.0.1:4100",
  "http://127.0.0.1:4101",
  "http://127.0.0.1:4102",
  "http://127.0.0.1:4111",
]);

for (const value of (process.env.ALLOWED_ORIGINS ?? "").split(",")) {
  const origin = value.trim();
  if (origin) defaultAllowedOrigins.add(origin);
}

// ─── Rate Limiting — Upstash Redis when configured, in-memory fallback ─────
// Behaviour:
//   • If UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set, every
//     rate-limit decision is made by Upstash via fetch (Edge-compatible).
//     This is the cluster-SAFE path: every aeronex-api replica on Railway
//     shares one counter per (rule, ip) key.
//   • If they are NOT set, fall back to the legacy in-memory Map. This keeps
//     localhost / single-instance dev working with zero new env vars.
//
// We use sliding-window for the legacy "global / auth / register / pwreset /
// cleanup" rules (matches the prior behaviour shape) and a separate
// token-bucket for the strict v2 rules (login / pwReset / writeApi).
const UPSTASH_REST_URL = process.env.UPSTASH_REDIS_REST_URL ?? "";
const UPSTASH_REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? "";
const USE_UPSTASH = Boolean(UPSTASH_REST_URL && UPSTASH_REST_TOKEN);

const upstashRedis = USE_UPSTASH
  ? new Redis({ url: UPSTASH_REST_URL, token: UPSTASH_REST_TOKEN })
  : null;

// ─── Legacy in-memory sliding-window (fallback only) ────────────────────────
interface SlidingWindow { timestamps: number[] }
const rateLimitStore = new Map<string, SlidingWindow>();

function checkRateLimitMem(key: string, windowMs: number, max: number): { allowed: boolean; remaining: number; retryAfterMs: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= max) {
    const retryAfterMs = windowMs - (now - entry.timestamps[0]);
    return { allowed: false, remaining: 0, retryAfterMs };
  }

  entry.timestamps.push(now);
  rateLimitStore.set(key, entry);
  return { allowed: true, remaining: max - entry.timestamps.length, retryAfterMs: 0 };
}

// ─── Cached Upstash sliding-window limiters (one per rule+window pair) ──────
const upstashLimiterCache = new Map<string, Ratelimit>();
function getUpstashSlidingLimiter(prefix: string, windowMs: number, max: number): Ratelimit {
  const cacheKey = `${prefix}:${windowMs}:${max}`;
  let limiter = upstashLimiterCache.get(cacheKey);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: upstashRedis!,
      // Upstash's `slidingWindow(max, window)` semantics match the in-memory implementation.
      limiter: Ratelimit.slidingWindow(max, `${windowMs} ms` as `${number} ms`),
      analytics: false,
      prefix: `mw:${prefix}`,
    });
    upstashLimiterCache.set(cacheKey, limiter);
  }
  return limiter;
}

async function checkRateLimit(key: string, windowMs: number, max: number, prefix: string): Promise<{ allowed: boolean; remaining: number; retryAfterMs: number }> {
  if (USE_UPSTASH) {
    const limiter = getUpstashSlidingLimiter(prefix, windowMs, max);
    const result = await limiter.limit(key);
    return {
      allowed: result.success,
      remaining: Math.max(0, result.remaining),
      retryAfterMs: result.success ? 0 : Math.max(0, result.reset - Date.now()),
    };
  }
  return checkRateLimitMem(key, windowMs, max);
}

// ─── Rate limit configurations ────────────────────────────────────
const IS_DEV = process.env.NODE_ENV !== "production";
const IS_LOCAL_STACK = [
  process.env.NEXTAUTH_URL,
  process.env.DATABASE_URL,
  process.env.ALLOWED_ORIGINS,
].some((value) => /localhost|127\.0\.0\.1/i.test(value ?? ""));
const RELAX_LOCAL_RATE_LIMITS = IS_DEV || IS_LOCAL_STACK;

const RATE_LIMITS: { pattern: RegExp; windowMs: number; max: number; keyPrefix: string }[] = [
  // Auth login: relaxed for localhost multi-portal testing even when the apps run in production mode.
  { pattern: /^\/api\/auth\/callback/, windowMs: 15 * 60 * 1000, max: RELAX_LOCAL_RATE_LIMITS ? 300 : 10, keyPrefix: "auth" },
  // Registration: 5 per hour per IP
  { pattern: /^\/api\/auth\/register/, windowMs: 60 * 60 * 1000, max: 5, keyPrefix: "register" },
  // Password reset: 5 per hour per IP (per-client limit is also enforced in the handler)
  // Matches BOTH the legacy /reset-password endpoint AND the new
  // /api/auth/password-reset/{request,confirm} email-flow routes.
  { pattern: /(\/reset-password$|^\/api\/auth\/password-reset\/)/, windowMs: 60 * 60 * 1000, max: 5, keyPrefix: "pwreset" },
  // Admin cleanup: 3 per hour per IP
  { pattern: /^\/api\/admin\/cleanup/, windowMs: 60 * 60 * 1000, max: 3, keyPrefix: "cleanup" },
  // Global: 200 requests per minute per IP (loose catch-all)
  { pattern: /^\/api\//, windowMs: 60 * 1000, max: 200, keyPrefix: "global" },
];

// Max window across all rules (used for cleanup — keep timestamps until the longest window expires)
const MAX_WINDOW_MS = Math.max(...RATE_LIMITS.map((r) => r.windowMs));

// Periodic cleanup every 5 minutes — only relevant for the in-memory fallback.
if (!USE_UPSTASH) {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of rateLimitStore) {
      entry.timestamps = entry.timestamps.filter((t) => now - t < MAX_WINDOW_MS);
      if (entry.timestamps.length === 0) rateLimitStore.delete(key);
    }
  }, 5 * 60 * 1000).unref?.();
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "127.0.0.1";
}

// ─── Token-bucket v2 (Upstash when configured, memory otherwise) ──────────
interface BucketState { tokens: number; lastRefillMs: number }
const buckets = new Map<string, BucketState>();

interface BucketRule { prefix: string; capacity: number; refillSec: number }
const BUCKET_RULES = {
  login:    { prefix: "b:login",    capacity: 5,  refillSec: 60 },
  pwReset:  { prefix: "b:pwreset",  capacity: 3,  refillSec: 15 * 60 },
  writeApi: { prefix: "b:writeapi", capacity: 60, refillSec: 60 },
} satisfies Record<string, BucketRule>;

function pickBucketRule(pathname: string, method: string): BucketRule | null {
  if (/^\/api\/auth\/(callback|login)/.test(pathname)) return BUCKET_RULES.login;
  // Hit the strict pwReset bucket for both the legacy /reset-password route
  // and the new email-flow request/confirm endpoints.
  if (/reset-password$/.test(pathname) || /^\/api\/auth\/password-reset\//.test(pathname)) return BUCKET_RULES.pwReset;
  if (/^\/api\//.test(pathname) && (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE")) {
    return BUCKET_RULES.writeApi;
  }
  return null;
}

function bucketCheckMem(key: string, rule: BucketRule): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const refillPerMs = rule.capacity / (rule.refillSec * 1000);
  const existing = buckets.get(key);
  const state: BucketState = existing
    ? { ...existing }
    : { tokens: rule.capacity, lastRefillMs: now };
  const elapsed = Math.max(0, now - state.lastRefillMs);
  state.tokens = Math.min(rule.capacity, state.tokens + elapsed * refillPerMs);
  state.lastRefillMs = now;
  if (state.tokens >= 1) {
    state.tokens -= 1;
    buckets.set(key, state);
    return { allowed: true, retryAfterSec: 0 };
  }
  const msToNext = Math.ceil((1 - state.tokens) / refillPerMs);
  buckets.set(key, state);
  return { allowed: false, retryAfterSec: Math.ceil(msToNext / 1000) };
}

// ─── Cached Upstash token-bucket limiters (one per BucketRule prefix) ──────
const upstashBucketCache = new Map<string, Ratelimit>();
function getUpstashTokenBucket(rule: BucketRule): Ratelimit {
  let limiter = upstashBucketCache.get(rule.prefix);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: upstashRedis!,
      // tokenBucket(refillRate, interval, maxTokens)
      // We refill the whole bucket every `refillSec` seconds (matches the
      // semantics of the in-memory implementation that refills proportionally).
      limiter: Ratelimit.tokenBucket(rule.capacity, `${rule.refillSec} s` as `${number} s`, rule.capacity),
      analytics: false,
      prefix: `mw:${rule.prefix}`,
    });
    upstashBucketCache.set(rule.prefix, limiter);
  }
  return limiter;
}

async function bucketCheck(key: string, rule: BucketRule): Promise<{ allowed: boolean; retryAfterSec: number }> {
  if (USE_UPSTASH) {
    const limiter = getUpstashTokenBucket(rule);
    const result = await limiter.limit(key);
    return {
      allowed: result.success,
      retryAfterSec: result.success ? 0 : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)),
    };
  }
  return bucketCheckMem(key, rule);
}

// ─── CSRF (Double-Submit Cookie) ─────────────────────────────────
const CSRF_COOKIE = "csrf-token";
const CSRF_HEADER = "x-csrf-token";
const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Paths exempt from CSRF (NextAuth handles its own, plus CSRF token endpoint)
function isCsrfExempt(pathname: string): boolean {
  return pathname.startsWith("/api/auth/") || pathname === "/api/csrf-token";
}

/**
 * Bearer-authenticated requests are inherently CSRF-safe.
 *
 * CSRF (Cross-Site Request Forgery) only works when the browser auto-attaches
 * a cookie to a request triggered from a malicious site. Mobile clients
 * authenticate via `Authorization: Bearer <token>` (stored in Keychain /
 * Keystore via expo-secure-store), and that header is NEVER auto-attached
 * by the browser — the attacker would need to read it from the victim's
 * device, at which point CSRF is moot. So we exempt Bearer-authed requests
 * from the double-submit-cookie check.
 *
 * This must be evaluated AFTER `isCsrfExempt` (path-based) because some auth
 * endpoints accept Bearer too but should still bypass via path.
 */
function isBearerAuthed(req: NextRequest): boolean {
  const auth = req.headers.get("authorization") ?? "";
  return /^Bearer\s+\S/i.test(auth);
}

function generateToken(): string {
  // crypto.randomUUID is available in Edge Runtime
  return crypto.randomUUID() + "-" + crypto.randomUUID();
}

// ─── Security Headers ────────────────────────────────────────────
function applySecurityHeaders(res: NextResponse) {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-XSS-Protection", "1; mode=block");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // HSTS — only set in production (when behind TLS)
  if (process.env.NODE_ENV === "production") {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }
}

// ─── CORS ────────────────────────────────────────────────────────
function applyCors(req: NextRequest, res: NextResponse) {
  const origin = req.headers.get("origin");
  if (!origin || !defaultAllowedOrigins.has(origin)) return res;

  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Credentials", "true");
  res.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.headers.set(
    "Access-Control-Allow-Headers",
    `Content-Type,Authorization,X-Tenant-Id,X-StepUp-Token,X-Demo-Realm,${CSRF_HEADER}`
  );
  res.headers.append("Vary", "Origin");
  return res;
}

// ═══════════════════════════════════════════════════════════════════
// MIDDLEWARE ENTRY POINT
// ═══════════════════════════════════════════════════════════════════

export async function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname;
  const method = req.method;

  // ── Preflight ─────────────────────────────────────────────────
  if (method === "OPTIONS") {
    return applyCors(req, new NextResponse(null, { status: 204 }));
  }

  // ── Rate Limiting (legacy sliding window — Upstash or memory) ─
  const clientIp = getClientIp(req);
  // Health probes and CSRF token bootstrap are intentionally exempt — they
  // are read-only, side-effect-free, and used by load balancers / k6 / browser
  // bootstrap which would otherwise tarpit the global 200/min cap.
  const isExemptFromRateLimit = pathname === "/api/health" || pathname === "/api/csrf-token";
  for (const rule of RATE_LIMITS) {
    if (isExemptFromRateLimit) break;
    if (rule.pattern.test(pathname)) {
      const key = `${rule.keyPrefix}:${clientIp}`;
      const result = await checkRateLimit(key, rule.windowMs, rule.max, rule.keyPrefix);
      if (!result.allowed) {
        const res = NextResponse.json(
          { error: "Too many requests. Please try again later." },
          { status: 429 }
        );
        res.headers.set("Retry-After", String(Math.ceil(result.retryAfterMs / 1000)));
        res.headers.set("X-RateLimit-Remaining", "0");
        applyCors(req, res);
        applySecurityHeaders(res);
        return res;
      }
      if (rule.keyPrefix !== "global") break;
    }
  }

  // ── Rate Limiting (token-bucket v2 — Upstash or memory) ───────
  if (!RELAX_LOCAL_RATE_LIMITS && !isExemptFromRateLimit) {
    const bucketRule = pickBucketRule(pathname, method);
    if (bucketRule) {
      const bk = `${bucketRule.prefix}:${clientIp}`;
      const r = await bucketCheck(bk, bucketRule);
      if (!r.allowed) {
        const res = NextResponse.json({ error: "rate_limited", retryAfterSec: r.retryAfterSec }, { status: 429 });
        res.headers.set("Retry-After", String(r.retryAfterSec));
        res.headers.set("X-RateLimit-Remaining", "0");
        applyCors(req, res);
        applySecurityHeaders(res);
        return res;
      }
    }
  }


  // ── CSRF Validation (Header-Only Mode) ────────────────────────
  // The API runs behind Next.js rewrite proxies (ports 4100-4102 → 4103).
  // Set-Cookie headers from this API never reach the browser through rewrites,
  // so cookie-vs-header comparison is impossible. Instead:
  //   1. Each frontend's middleware.ts sets the csrf-token cookie on its own domain.
  //   2. api-client.ts reads that cookie and sends X-CSRF-Token header.
  //   3. This middleware validates header PRESENCE (non-empty, well-formed).
  // In production, a reverse proxy should forward the cookie for comparison.
  if (STATE_CHANGING.has(method) && !isCsrfExempt(pathname) && !isBearerAuthed(req)) {
    const csrfHeader = req.headers.get(CSRF_HEADER);

    if (!csrfHeader || csrfHeader.length < 10) {
      if (process.env.NODE_ENV === "production") {
        const res = NextResponse.json(
          { error: "CSRF token missing or invalid. Include the X-CSRF-Token header." },
          { status: 403 }
        );
        applyCors(req, res);
        applySecurityHeaders(res);
        return res;
      }
      // Dev mode: warn but allow through
      const response = NextResponse.next();
      response.headers.set("X-CSRF-Warning", "CSRF header missing - skipped in dev mode");
      applyCors(req, response);
      applySecurityHeaders(response);
      return response;
    }
  }

  // ── Continue (with informational subdomain → tenant resolution) ──
  // We attach the resolved tenant id as a REQUEST header so downstream
  // routes can read it via headers().get(RESOLVED_TENANT_HEADER) without
  // adding a JSON parse on every request. This DOES NOT gate any access —
  // RBAC remains the sole authority and is unchanged. Inbound spoofing of
  // this header is neutralised because we always overwrite it here.
  const resolved = resolveTenantFromHost(req.headers.get("host"));
  const fwdHeaders = new Headers(req.headers);
  if (resolved.tenantId) {
    fwdHeaders.set(RESOLVED_TENANT_HEADER, resolved.tenantId);
  } else {
    fwdHeaders.delete(RESOLVED_TENANT_HEADER);
  }
  const response = NextResponse.next({ request: { headers: fwdHeaders } });
  applyCors(req, response);
  applySecurityHeaders(response);
  return response;
}

export const config = {
  matcher: "/api/:path*",
};
