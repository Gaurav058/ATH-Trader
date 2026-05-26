/**
 * Market-data in-memory TTL cache.
 *
 * Why this exists
 * ───────────────
 * Twelve Data basic tier ships 800 credits/day. A single open terminal with a
 * 5-symbol Market Watch streaming at hz=1 burns ~18,000 credits/hour without
 * caching. We exhausted the daily quota during Gate-4 testing on 2026-05-26
 * (3,245/800 observed).
 *
 * Design
 * ──────
 * Keyed by (tenantId, providerKey, kind, key). TTL chosen so that on basic tier
 * a sustained 1Hz client SSE only hits the upstream once per cache window:
 *
 *   • quote:    30s TTL — upstream is minute-aligned on basic tier anyway.
 *   • ohlc.1m:  30s TTL — 1m bars only update once a minute.
 *   • ohlc.5m+: 60s TTL.
 *   • symbol:   3600s TTL — symbol metadata barely changes.
 *
 * Stale-while-revalidate semantics
 * ────────────────────────────────
 * Reads within TTL return the cached value synchronously (no upstream call).
 * Reads after TTL but within `STALE_GRACE_MS` (default 30s) return the cached
 * value AND fire-and-forget a refresh. Reads after the grace window block on
 * the upstream.
 *
 * This is process-local. Vercel's serverless model gives each lambda instance
 * its own copy; that's acceptable because (a) the alternative is Redis round-
 * trips that themselves cost time + money, and (b) hot lambdas stay warm long
 * enough to be useful. If we move to long-running Node servers later this
 * trivially upgrades to a shared LRU.
 */

type CacheKind = "quote" | "ohlc" | "symbol";

type Entry<T> = {
  value: T;
  storedAt: number;
  ttlMs: number;
};

const STORE = new Map<string, Entry<unknown>>();
const INFLIGHT = new Map<string, Promise<unknown>>();

const STALE_GRACE_MS = 30_000;

function k(tenantId: string | null | undefined, providerKey: string, kind: CacheKind, key: string) {
  return `${tenantId ?? "_"}::${providerKey}::${kind}::${key}`;
}

export function defaultTtl(kind: CacheKind, detail?: string): number {
  switch (kind) {
    case "quote":
      return 30_000;
    case "ohlc": {
      const isMinute = detail === "1m";
      return isMinute ? 30_000 : 60_000;
    }
    case "symbol":
      return 60 * 60 * 1000;
    default:
      return 30_000;
  }
}

/**
 * getOrFetch — cache-aside read.
 *
 *   - Fresh hit  (age < ttl)              → return cached, no upstream.
 *   - Stale hit  (ttl < age < ttl+grace)  → return cached, refresh in background.
 *   - Cold miss  (age >= ttl+grace)       → await upstream, cache, return.
 *
 * Coalesces concurrent misses so N parallel callers cause 1 upstream call.
 */
export async function getOrFetch<T>(
  cacheKey: { tenantId: string | null | undefined; providerKey: string; kind: CacheKind; key: string },
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<{ value: T; cached: boolean; stale: boolean }> {
  const fullKey = k(cacheKey.tenantId, cacheKey.providerKey, cacheKey.kind, cacheKey.key);
  const now = Date.now();
  const entry = STORE.get(fullKey) as Entry<T> | undefined;

  if (entry) {
    const age = now - entry.storedAt;
    if (age < entry.ttlMs) {
      return { value: entry.value, cached: true, stale: false };
    }
    if (age < entry.ttlMs + STALE_GRACE_MS) {
      // Stale-while-revalidate: serve old, refresh quietly.
      if (!INFLIGHT.has(fullKey)) {
        const p = fetcher()
          .then((v) => {
            STORE.set(fullKey, { value: v, storedAt: Date.now(), ttlMs });
            return v;
          })
          .catch(() => entry.value)
          .finally(() => { INFLIGHT.delete(fullKey); });
        INFLIGHT.set(fullKey, p);
      }
      return { value: entry.value, cached: true, stale: true };
    }
  }

  // Cold miss / fully expired. Coalesce concurrent waiters.
  const existing = INFLIGHT.get(fullKey) as Promise<T> | undefined;
  if (existing) {
    const value = await existing;
    return { value, cached: false, stale: false };
  }

  const p = fetcher()
    .then((v) => {
      STORE.set(fullKey, { value: v, storedAt: Date.now(), ttlMs });
      return v;
    })
    .finally(() => { INFLIGHT.delete(fullKey); });
  INFLIGHT.set(fullKey, p);

  const value = await p;
  return { value, cached: false, stale: false };
}

/**
 * peek — read the cache without triggering a fetch.
 *
 * Returns the cached value if present AND within TTL+grace window.
 * Returns null otherwise. Never calls the upstream.
 *
 * Useful when the caller wants to batch multiple cache misses into a single
 * upstream call (see TwelveData.getLatestQuotes), instead of letting each
 * miss kick off its own fetcher.
 */
export function peek<T>(cacheKey: { tenantId: string | null | undefined; providerKey: string; kind: CacheKind; key: string }): { value: T; stale: boolean } | null {
  const fullKey = k(cacheKey.tenantId, cacheKey.providerKey, cacheKey.kind, cacheKey.key);
  const entry = STORE.get(fullKey) as Entry<T> | undefined;
  if (!entry) return null;
  const age = Date.now() - entry.storedAt;
  if (age >= entry.ttlMs + STALE_GRACE_MS) return null;
  return { value: entry.value, stale: age >= entry.ttlMs };
}

/**
 * put — write a value into the cache with the given TTL.
 *
 * Used after a batched upstream call to seed per-symbol entries so subsequent
 * single-symbol reads hit the cache.
 */
export function put<T>(cacheKey: { tenantId: string | null | undefined; providerKey: string; kind: CacheKind; key: string }, value: T, ttlMs: number) {
  const fullKey = k(cacheKey.tenantId, cacheKey.providerKey, cacheKey.kind, cacheKey.key);
  STORE.set(fullKey, { value, storedAt: Date.now(), ttlMs });
}

/** Manual invalidation — used by admin tools when re-binding feed providers. */
export function invalidateAll() {
  STORE.clear();
  INFLIGHT.clear();
}

export function invalidateTenant(tenantId: string) {
  const prefix = `${tenantId}::`;
  for (const key of STORE.keys()) {
    if (key.startsWith(prefix)) STORE.delete(key);
  }
}

/** Diagnostics — exposed via internal admin endpoints when needed. */
export function snapshot() {
  return {
    size: STORE.size,
    inflight: INFLIGHT.size,
  };
}
