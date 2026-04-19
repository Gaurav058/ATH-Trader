/**
 * In-memory sliding-window rate limiter — Route-Level Utility.
 *
 * NOTE: The primary rate limiting for auth/registration/global endpoints
 * is enforced in middleware.ts (IP-based). This module provides ADDITIONAL
 * per-entity rate limits for use inside individual route handlers
 * (e.g., per-client password reset limits).
 *
 * Production upgrade: swap the Map for Redis (e.g. ioredis + sorted-set)
 * so limits survive restarts and work across multiple server instances.
 *
 * Usage:
 *   import { passwordResetLimiter } from "@/lib/rate-limit";
 *   if (!passwordResetLimiter.check(clientId)) return json400("Rate limited");
 */

export interface RateLimiterOptions {
  /** Window duration in milliseconds */
  windowMs: number;
  /** Max requests per window per key */
  max: number;
}

export interface RateLimiter {
  /** Returns true if request is allowed, false if rate-limited. */
  check(key: string): boolean;
  /** Returns remaining requests for a key. */
  remaining(key: string): number;
  /** Returns milliseconds until the oldest request in the window expires. */
  retryAfterMs(key: string): number;
}

const stores = new Map<string, Map<string, number[]>>();

/**
 * Periodic cleanup: every 5 minutes, purge expired timestamps from all stores.
 * This prevents unbounded memory growth from unique keys that never repeat.
 */
// Track each store's window duration so cleanup uses the correct expiry
const storeWindows = new Map<string, number>();

let cleanupScheduled = false;
function scheduleCleanup() {
  if (cleanupScheduled) return;
  cleanupScheduled = true;
  setInterval(() => {
    const now = Date.now();
    for (const [storeKey, store] of stores) {
      const windowMs = storeWindows.get(storeKey) ?? 3_600_000;
      for (const [key, timestamps] of store) {
        const fresh = timestamps.filter((t) => now - t < windowMs);
        if (fresh.length === 0) {
          store.delete(key);
        } else {
          store.set(key, fresh);
        }
      }
    }
  }, 5 * 60 * 1000).unref();
}

export function createRateLimiter(opts: RateLimiterOptions): RateLimiter {
  const storeKey = `${opts.windowMs}-${opts.max}`;
  if (!stores.has(storeKey)) stores.set(storeKey, new Map());
  const store = stores.get(storeKey)!;
  storeWindows.set(storeKey, opts.windowMs);
  scheduleCleanup();

  function getTimestamps(key: string): number[] {
    const now = Date.now();
    const raw = store.get(key) ?? [];
    const valid = raw.filter((t) => now - t < opts.windowMs);
    store.set(key, valid);
    return valid;
  }

  return {
    check(key: string): boolean {
      const timestamps = getTimestamps(key);
      if (timestamps.length >= opts.max) return false;
      timestamps.push(Date.now());
      store.set(key, timestamps);
      return true;
    },
    remaining(key: string): number {
      return Math.max(0, opts.max - getTimestamps(key).length);
    },
    retryAfterMs(key: string): number {
      const timestamps = getTimestamps(key);
      if (timestamps.length < opts.max) return 0;
      return opts.windowMs - (Date.now() - timestamps[0]);
    },
  };
}

/* ── Pre-configured limiters for known endpoints ──────────────── */

/** Login: 10 attempts per 15 minutes per IP */
export const authLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
});

/** Password reset: 3 per hour per client ID (already exists inline, now centralised) */
export const passwordResetLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 3,
});

/** Registration: 5 per hour per IP */
export const registrationLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
});

/** Admin cleanup: 2 per hour per user */
export const adminCleanupLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 2,
});

/** General API: 120 requests per minute per IP (loose global limit) */
export const globalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
});
