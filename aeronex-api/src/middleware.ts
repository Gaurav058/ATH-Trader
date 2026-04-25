import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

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

// ─── Rate Limiting (in-memory sliding window) ────────────────────
// Simple in-memory implementation. For multi-instance production,
// replace with Redis-backed store.
interface SlidingWindow {
  timestamps: number[];
}
const rateLimitStore = new Map<string, SlidingWindow>();

function checkRateLimit(key: string, windowMs: number, max: number): { allowed: boolean; remaining: number; retryAfterMs: number } {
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
  { pattern: /\/reset-password$/, windowMs: 60 * 60 * 1000, max: 5, keyPrefix: "pwreset" },
  // Admin cleanup: 3 per hour per IP
  { pattern: /^\/api\/admin\/cleanup/, windowMs: 60 * 60 * 1000, max: 3, keyPrefix: "cleanup" },
  // Global: 200 requests per minute per IP (loose catch-all)
  { pattern: /^\/api\//, windowMs: 60 * 1000, max: 200, keyPrefix: "global" },
];

// Max window across all rules (used for cleanup — keep timestamps until the longest window expires)
const MAX_WINDOW_MS = Math.max(...RATE_LIMITS.map((r) => r.windowMs));

// Periodic cleanup every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    entry.timestamps = entry.timestamps.filter((t) => now - t < MAX_WINDOW_MS);
    if (entry.timestamps.length === 0) rateLimitStore.delete(key);
  }
}, 5 * 60 * 1000).unref?.();

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "127.0.0.1";
}

// ─── Token-bucket v2 (memory only inside Edge middleware) ─────────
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
  if (/reset-password$/.test(pathname)) return BUCKET_RULES.pwReset;
  if (/^\/api\//.test(pathname) && (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE")) {
    return BUCKET_RULES.writeApi;
  }
  return null;
}

function bucketCheck(key: string, rule: BucketRule): { allowed: boolean; retryAfterSec: number } {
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

// ─── CSRF (Double-Submit Cookie) ─────────────────────────────────
const CSRF_COOKIE = "csrf-token";
const CSRF_HEADER = "x-csrf-token";
const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Paths exempt from CSRF (NextAuth handles its own, plus CSRF token endpoint)
function isCsrfExempt(pathname: string): boolean {
  return pathname.startsWith("/api/auth/") || pathname === "/api/csrf-token";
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

export function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname;
  const method = req.method;

  // ── Preflight ─────────────────────────────────────────────────
  if (method === "OPTIONS") {
    return applyCors(req, new NextResponse(null, { status: 204 }));
  }

  // ── Rate Limiting (legacy sliding window) ─────────────────────
  const clientIp = getClientIp(req);
  // Health probes and CSRF token bootstrap are intentionally exempt — they
  // are read-only, side-effect-free, and used by load balancers / k6 / browser
  // bootstrap which would otherwise tarpit the global 200/min cap.
  const isExemptFromRateLimit = pathname === "/api/health" || pathname === "/api/csrf-token";
  for (const rule of RATE_LIMITS) {
    if (isExemptFromRateLimit) break;
    if (rule.pattern.test(pathname)) {
      const key = `${rule.keyPrefix}:${clientIp}`;
      const result = checkRateLimit(key, rule.windowMs, rule.max);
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

  // ── Rate Limiting (token-bucket v2 — tighter, single-burst) ───
  // Layered on top of the sliding window. Memory adapter only here because
  // middleware runs per-request and we do not want to await Redis on every
  // call. Bucket Redis adapter is used by route-handler-level checks.
  if (!RELAX_LOCAL_RATE_LIMITS && !isExemptFromRateLimit) {
    const bucketRule = pickBucketRule(pathname, method);
    if (bucketRule) {
      const bk = `${bucketRule.prefix}:${clientIp}`;
      const r = bucketCheck(bk, bucketRule);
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
  if (STATE_CHANGING.has(method) && !isCsrfExempt(pathname)) {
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

  // ── Continue ──────────────────────────────────────────────────
  const response = NextResponse.next();
  applyCors(req, response);
  applySecurityHeaders(response);
  return response;
}

export const config = {
  matcher: "/api/:path*",
};
