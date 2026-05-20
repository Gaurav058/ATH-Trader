/**
 * Token-Bucket Rate Limiter — adapter pattern.
 *
 * Sits alongside the legacy sliding-window `rate-limit.ts`. New code should
 * prefer this module; legacy module remains for backwards compatibility.
 *
 * Adapters:
 *   - MemoryRateLimitAdapter: in-process Map. Default; single-node only.
 *   - RedisRateLimitAdapter:  loaded only when REDIS_URL is set. Token-bucket
 *     state shared across nodes via a JSON blob per key + EX TTL.
 *
 * Public API:
 *   const limiter = getBucketLimiter();
 *   const r = await limiter.consume("login:1.2.3.4", RULES.login);
 *   if (!r.allowed) return new Response("rate limited", {
 *     status: 429, headers: { "Retry-After": String(r.retryAfterSec) },
 *   });
 */

export interface RateLimitRule {
  /** Maximum tokens in the bucket (= burst size). */
  capacity: number;
  /** Seconds for the bucket to refill from empty back to capacity. */
  refillSec: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  resetAt: string;
}

export interface RateLimitAdapter {
  consume(key: string, rule: RateLimitRule, nowMs?: number): Promise<RateLimitResult>;
  reset(): Promise<void>;
  readonly kind: "memory" | "redis";
}

interface BucketState {
  tokens: number;
  lastRefillMs: number;
}

/* ─── Memory adapter ───────────────────────────────────────────────────── */

export class MemoryRateLimitAdapter implements RateLimitAdapter {
  readonly kind = "memory" as const;
  private buckets = new Map<string, BucketState>();

  async consume(key: string, rule: RateLimitRule, nowMs = Date.now()): Promise<RateLimitResult> {
    const refillPerMs = rule.capacity / (rule.refillSec * 1000);
    const existing = this.buckets.get(key);
    const state: BucketState = existing
      ? { ...existing }
      : { tokens: rule.capacity, lastRefillMs: nowMs };

    const elapsed = Math.max(0, nowMs - state.lastRefillMs);
    state.tokens = Math.min(rule.capacity, state.tokens + elapsed * refillPerMs);
    state.lastRefillMs = nowMs;

    if (state.tokens >= 1) {
      state.tokens -= 1;
      this.buckets.set(key, state);
      return {
        allowed: true,
        remaining: Math.floor(state.tokens),
        retryAfterSec: 0,
        resetAt: new Date(nowMs + Math.ceil(1 / refillPerMs)).toISOString(),
      };
    }

    const msToNext = Math.ceil((1 - state.tokens) / refillPerMs);
    this.buckets.set(key, state);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.ceil(msToNext / 1000),
      resetAt: new Date(nowMs + msToNext).toISOString(),
    };
  }

  async reset() {
    this.buckets.clear();
  }
}

/* ─── Redis adapter (loaded lazily — wired but not exercised in v1.0.0-gtm) ─ */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RedisLikeClient = any;

export class RedisRateLimitAdapter implements RateLimitAdapter {
  readonly kind = "redis" as const;
  private client: RedisLikeClient;
  private prefix: string;

  constructor(client: RedisLikeClient, prefix = "rl:") {
    this.client = client;
    this.prefix = prefix;
  }

  async consume(key: string, rule: RateLimitRule, nowMs = Date.now()): Promise<RateLimitResult> {
    const k = this.prefix + key;
    const raw = (await this.client.get(k)) as string | null;
    const refillPerMs = rule.capacity / (rule.refillSec * 1000);
    const existing: BucketState | null = raw ? (JSON.parse(raw) as BucketState) : null;
    const state: BucketState = existing
      ? { ...existing }
      : { tokens: rule.capacity, lastRefillMs: nowMs };

    const elapsed = Math.max(0, nowMs - state.lastRefillMs);
    state.tokens = Math.min(rule.capacity, state.tokens + elapsed * refillPerMs);
    state.lastRefillMs = nowMs;

    let allowed = false;
    let retryAfterSec = 0;
    if (state.tokens >= 1) {
      state.tokens -= 1;
      allowed = true;
    } else {
      retryAfterSec = Math.ceil((1 - state.tokens) / refillPerMs / 1000);
    }
    await this.client.set(k, JSON.stringify(state), "EX", rule.refillSec * 2);
    return {
      allowed,
      remaining: Math.max(0, Math.floor(state.tokens)),
      retryAfterSec,
      resetAt: new Date(nowMs + (allowed ? 0 : retryAfterSec * 1000)).toISOString(),
    };
  }

  async reset() {
    let cursor = "0";
    do {
      const [next, keys] = (await this.client.scan(cursor, "MATCH", this.prefix + "*", "COUNT", 100)) as [
        string,
        string[],
      ];
      cursor = next;
      if (keys.length) await this.client.del(...keys);
    } while (cursor !== "0");
  }
}

/* ─── Factory + standard rules ─────────────────────────────────────────── */

let cached: RateLimitAdapter | null = null;

export function getBucketLimiter(): RateLimitAdapter {
  if (cached) return cached;
  const url = process.env.REDIS_URL;
  if (url && url.length > 0) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Redis = require("ioredis");
      const client = new Redis(url);
      cached = new RedisRateLimitAdapter(client);
      return cached;
    } catch {
      // Fall through silently to memory adapter; do not crash on Redis init.
    }
  }
  cached = new MemoryRateLimitAdapter();
  return cached;
}

/** Test-only: reset the cached adapter so tests can swap or clear it. */
export function _resetBucketLimiter(adapter: RateLimitAdapter | null = null) {
  cached = adapter;
}

export const RULES = {
  /** /api/auth/login — 5 attempts per minute per IP */
  login: { capacity: 5, refillSec: 60 } satisfies RateLimitRule,
  /** Password reset — 3 attempts per 15 minutes */
  passwordReset: { capacity: 3, refillSec: 15 * 60 } satisfies RateLimitRule,
  /** Generic write API — 60 per minute per user */
  writeApi: { capacity: 60, refillSec: 60 } satisfies RateLimitRule,
  /**
   * /api/trades POST — 30 opens per minute per (tenant, user).
   * Tuned so a normal active trader (≤ 1 open every 2s) is never blocked,
   * but a runaway script or compromised client can't blast the matching
   * pipeline / quote service. Bypassed for BROKER realm (dealer desk may
   * batch-book on behalf of clients).
   */
  tradeOpen: { capacity: 30, refillSec: 60 } satisfies RateLimitRule,
} as const;

export function ipKey(req: Request, prefix: string): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  const ip = fwd.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  return `${prefix}:${ip}`;
}

/**
 * Wrap a route handler with bucket-based rate limiting. Returns 429 with
 * Retry-After when blocked. Caller supplies the key derivation function so
 * different routes can key by IP / user / tenant.
 */
export function withRateLimit<TReq extends Request>(
  rule: RateLimitRule,
  keyFor: (req: TReq) => string,
  handler: (req: TReq) => Promise<Response> | Response,
): (req: TReq) => Promise<Response> {
  return async (req: TReq) => {
    const limiter = getBucketLimiter();
    const r = await limiter.consume(keyFor(req), rule);
    if (!r.allowed) {
      return new Response(JSON.stringify({ error: "rate_limited", retryAfterSec: r.retryAfterSec }), {
        status: 429,
        headers: {
          "content-type": "application/json",
          "Retry-After": String(r.retryAfterSec),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": r.resetAt,
        },
      });
    }
    const resp = await handler(req);
    try {
      resp.headers.set("X-RateLimit-Remaining", String(r.remaining));
      resp.headers.set("X-RateLimit-Reset", r.resetAt);
    } catch {
      // Some Response objects have read-only headers (e.g. NextResponse.redirect)
    }
    return resp;
  };
}
