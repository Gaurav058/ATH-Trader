# Twelve Data Rate-Limit Retry + Stale Fallback Spec

**Date:** 2026-06-04
**Author:** Claude (diagnosis + spec)
**Audience:** AJ / GS / AJJU (whoever picks this up)
**Status:** Ready to implement
**Estimated effort:** 3-4 hours
**Severity:** Production-impacting flakiness on chart loads, quote freshness, and refresh consistency

---

## 1. Problem

Twelve Data **basic tier** ships **8 requests per minute** (per-minute, not daily). On every client-terminal page load, the burst of concurrent fetches (FeedStatusPill probe + chart OHLC + symbol resolution + watchlist quotes + SSE stream) exceeds 8 calls in the same minute window. Whichever calls are queued after the 8th get HTTP `429 Too Many Requests`. Our current code path propagates that 429 straight to the client as a 503 with `{"error":"market-data-unavailable","reason":"upstream-error","message":"Twelve Data request failed with HTTP 429"}`.

User-visible symptoms (verified 2026-06-04 in screenshots):
- XAUUSD chart shows "Loading chart data…" forever or shows a partial chart
- Bid/Ask in symbol header shows `—`
- Bottom feed pill flips to red **FEED DOWN** repeatedly
- Refresh behavior is non-deterministic: sometimes loads, sometimes doesn't
- Market Watch shows "No symbols match filter" even when symbols exist

What we already did (Fix 5a, merged 2026-06-04):
- Reduced FeedStatusPill polling from 5s → 30s (12 req/min → 2 req/min)
- Net effect: improved baseline burn but **did not eliminate** burst-driven 429s

What's NOT fixing this:
- Higher cache TTLs alone — cold caches on fresh page loads still burst
- Faster server-side code — the wait is upstream
- Client-side coalescing alone — the proxy at /api/* already batches, but cold pages still race

---

## 2. Architectural decision

### The fix has two halves:

**Half A: Adapter-level retry-with-backoff for transient upstream failures**
- Detect HTTP 429 in `fetchJson()` in `twelve-data.ts`
- Honour Twelve Data's `Retry-After` header when present
- Apply exponential backoff (capped) when no `Retry-After`
- Retry up to N times within a bounded total time budget
- On final failure, throw — let cache layer handle stale fallback

**Half B: Cache layer extended to serve stale on terminal upstream failure**
- When the underlying `fetcher` throws (e.g. all retries exhausted), `getOrFetch` checks for ANY cached entry, even past the stale grace window
- If found, return it with `degraded: true` flag
- Caller (API handler) returns 200 with the cached payload + `X-Provider-Reason: rate-limited-serving-stale` header
- Client gets old-but-real data instead of a 503
- Only when there's NO cache entry at all do we propagate the error

### Why this combination

| Scenario | Without fix | With fix |
|---|---|---|
| First page load, all caches cold, 12 concurrent reqs | 4 succeed, 8 return 503 → broken UI | 4 succeed immediately, 8 retry after `Retry-After` and succeed within seconds → working UI |
| Burst saturated, retry budget exhausted | 503 → broken UI | Serve stale from cache → degraded but usable UI |
| No cache, no retry success | 503 → broken UI | 503 → broken UI (no improvement; rare in steady state) |

### Why not just rely on Half B (stale-only)?

Stale fallback only works when there IS a cache entry. On cold cache (first page load), there's nothing to serve. Half A solves the cold-cache burst by absorbing the rate-limit pressure with retries within a few seconds, which is acceptable latency for chart loads.

### Why not just Half A (retry-only)?

Retry adds latency. If we ONLY retry, the FeedStatusPill (which calls every 30s) would block for 2-5 seconds on every rate-limited tick, making the pill response sluggish. Half B serves stale instantly for cache-hits while Half A handles the cold-miss path.

---

## 3. Implementation Steps

### Step 3.1 — Add retry constants to `twelve-data.ts`

Near the top of the file (around the existing constants), add:

```typescript
// Retry policy for upstream rate-limit / transient failures.
// Total budget is bounded so the API doesn't hold the client connection open
// indefinitely. 5 attempts × backoff cap of 1.5s lands around ~4s worst case,
// which is acceptable for chart-load UX.
const RETRY_MAX_ATTEMPTS = 5;
const RETRY_BASE_BACKOFF_MS = 250;
const RETRY_MAX_BACKOFF_MS = 1_500;
const RETRY_TOTAL_BUDGET_MS = 5_000;
const RETRY_STATUS_CODES = new Set([429, 502, 503, 504]);

function backoffMs(attempt: number): number {
  // Full jitter exponential backoff
  const exp = Math.min(RETRY_BASE_BACKOFF_MS * Math.pow(2, attempt), RETRY_MAX_BACKOFF_MS);
  return Math.floor(Math.random() * exp);
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  // Twelve Data sends seconds as an integer. Spec also allows HTTP-date.
  const asInt = parseInt(header, 10);
  if (!Number.isNaN(asInt) && asInt > 0) return asInt * 1000;
  const asDate = Date.parse(header);
  if (!Number.isNaN(asDate)) return Math.max(0, asDate - Date.now());
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```

### Step 3.2 — Replace the fetch in `fetchJson` with a retry loop

**Current code** (around lines 200-243 of `twelve-data.ts`):

```typescript
private async fetchJson<T>(runtime, path, params) {
  // ... build URL ...
  const startedAt = Date.now();
  const response = await fetch(url.toString(), { /* ... */ });
  const latencyMs = Date.now() - startedAt;
  void recordTwelveDataCall({ /* ... */ });
  if (!response.ok) {
    throw new Error(`Twelve Data request failed with HTTP ${response.status}`);
  }
  const data = await response.json() as T & { status?: string; message?: string };
  if (data?.status === "error") {
    throw new Error(data.message ?? "Twelve Data returned an error");
  }
  return { data, latencyMs, staleAfterMs: config.staleAfterMs };
}
```

**Replace with** (preserves all existing behavior, adds retry logic):

```typescript
private async fetchJson<T>(runtime, path, params) {
  const config = readRuntimeConfig(runtime);
  if (!runtime.credentialValue) {
    throw new Error("Twelve Data credential reference is not configured");
  }
  const url = new URL(path, config.baseUrl.endsWith("/") ? config.baseUrl : `${config.baseUrl}/`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });
  url.searchParams.set("apikey", runtime.credentialValue);

  const startedAt = Date.now();
  const deadline = startedAt + RETRY_TOTAL_BUDGET_MS;
  let lastErrorStatus: number | null = null;
  let lastErrorBody: string | null = null;

  for (let attempt = 0; attempt < RETRY_MAX_ATTEMPTS; attempt++) {
    if (Date.now() > deadline) break;

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });

    // Credit accounting fires on every HTTP attempt, including retries —
    // because each one IS a credit on Twelve Data's billing model.
    void recordTwelveDataCall({
      tenantId: runtime.tenantId ?? null,
      endpoint: path,
      ok: response.ok,
    });

    if (response.ok) {
      const latencyMs = Date.now() - startedAt;
      const data = await response.json() as T & { status?: string; message?: string };
      if (data && typeof data === "object" && "status" in data && data.status === "error") {
        throw new Error(data.message ?? "Twelve Data returned an error");
      }
      return { data, latencyMs, staleAfterMs: config.staleAfterMs };
    }

    lastErrorStatus = response.status;
    try {
      lastErrorBody = await response.text();
    } catch { lastErrorBody = null; }

    // Non-retryable error? bail immediately.
    if (!RETRY_STATUS_CODES.has(response.status)) {
      throw new Error(`Twelve Data request failed with HTTP ${response.status}`);
    }

    // Compute wait. Prefer Retry-After, fall back to backoff.
    const retryAfter = parseRetryAfter(response.headers.get("retry-after"));
    const wait = retryAfter ?? backoffMs(attempt);

    // Don't wait past our total budget.
    const remaining = deadline - Date.now();
    if (wait > remaining) break;

    // Telemetry — visible in Vercel logs for observability.
    console.warn(
      `[twelve-data] retry attempt=${attempt + 1}/${RETRY_MAX_ATTEMPTS} ` +
      `status=${response.status} wait=${wait}ms ` +
      `path=${path} symbol=${params.symbol ?? "-"}`
    );

    await sleep(wait);
  }

  throw new Error(
    `Twelve Data request failed with HTTP ${lastErrorStatus ?? "?"} ` +
    `after ${RETRY_MAX_ATTEMPTS} attempts ` +
    `(budget ${RETRY_TOTAL_BUDGET_MS}ms exhausted)`
  );
}
```

**What this preserves:**
- All existing error messages for non-retryable failures
- Credit accounting per HTTP attempt
- `staleAfterMs` and `latencyMs` return shape
- Twelve Data's `{status: "error"}` payload handling
- Request timeout via `AbortSignal.timeout`

**What this adds:**
- Up to 5 attempts on 429/502/503/504
- Respect for `Retry-After` header
- Total budget cap of 5 seconds (per request, not per attempt)
- Exponential backoff with jitter when no `Retry-After`
- Log lines for each retry (observable in Vercel logs)

### Step 3.3 — Extend `cache.ts:getOrFetch` to serve stale on fetcher throw

Current signature:
```typescript
export async function getOrFetch<T>(
  cacheKey: { tenantId, providerKey, kind, key },
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<{ value: T; cached: boolean; stale: boolean }>
```

**Add a fourth return field `degraded: boolean`** — true when fetcher failed but we served a stale cache entry.

**Reference implementation** (engineer should integrate with existing `STORE` map and `INFLIGHT` coalescing):

```typescript
export async function getOrFetch<T>(
  cacheKey: { tenantId: string | null | undefined; providerKey: string; kind: CacheKind; key: string },
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<{ value: T; cached: boolean; stale: boolean; degraded: boolean }> {
  const fullKey = k(cacheKey.tenantId, cacheKey.providerKey, cacheKey.kind, cacheKey.key);
  const entry = STORE.get(fullKey) as Entry<T> | undefined;
  const now = Date.now();

  // Fresh hit
  if (entry && now - entry.storedAt < entry.ttlMs) {
    return { value: entry.value, cached: true, stale: false, degraded: false };
  }

  // Stale within grace — return cached and fire-and-forget refresh
  if (entry && now - entry.storedAt < entry.ttlMs + STALE_GRACE_MS) {
    // Coalesce background refreshes
    if (!INFLIGHT.has(fullKey)) {
      const refreshPromise = fetcher()
        .then((value) => {
          STORE.set(fullKey, { value, storedAt: Date.now(), ttlMs });
          return value;
        })
        .catch((err) => {
          // Swallow — we already returned the stale value to the caller.
          console.warn(`[market-data-cache] background refresh failed key=${fullKey} err=${(err as Error).message}`);
          return entry.value;
        })
        .finally(() => INFLIGHT.delete(fullKey));
      INFLIGHT.set(fullKey, refreshPromise);
    }
    return { value: entry.value, cached: true, stale: true, degraded: false };
  }

  // Cold miss — must await upstream
  if (!INFLIGHT.has(fullKey)) {
    const fetchPromise = fetcher()
      .then((value) => {
        STORE.set(fullKey, { value, storedAt: Date.now(), ttlMs });
        return value;
      })
      .finally(() => INFLIGHT.delete(fullKey));
    INFLIGHT.set(fullKey, fetchPromise);
  }

  try {
    const value = (await INFLIGHT.get(fullKey)) as T;
    return { value, cached: false, stale: false, degraded: false };
  } catch (err) {
    // NEW: stale fallback path.
    // If upstream failed (likely rate-limit exhausted retries), and we have
    // ANY cache entry — even past the stale grace window — serve it as
    // degraded. Better stale data than no data.
    if (entry) {
      console.warn(
        `[market-data-cache] upstream failed, serving stale ` +
        `key=${fullKey} age=${now - entry.storedAt}ms err=${(err as Error).message}`
      );
      return { value: entry.value, cached: true, stale: true, degraded: true };
    }
    // No cache at all — propagate the failure.
    throw err;
  }
}
```

### Step 3.4 — Update the API handlers to surface `degraded` to the client

In each `/api/{quotes,ohlc,symbols/lookup}/route.ts`, the handler currently does something like:

```typescript
const result = await getCanonicalQuotes(...);
return json(result);
```

Update to:

```typescript
const result = await getCanonicalQuotes(...);
return json(result, {
  status: 200,
  headers: result.degraded ? { "X-Provider-Reason": "rate-limited-serving-stale" } : undefined,
});
```

And in the service layer (`market-data/service.ts` or wherever `getCanonicalQuotes` lives), propagate the `degraded` flag through:

```typescript
const { value, degraded } = await getOrFetch(...);
return { quotes: value, degraded };
```

### Step 3.5 — Optional client-side UX hint

In `feed-status-pill.tsx`, read the `X-Provider-Reason` response header and show an amber "Feed Lag (cached)" instead of green when degraded. This is optional — the existing freshness-based label will already show amber once the cached `updatedAt` is older than `LAGGING_AFTER_MS`. Skip for now.

---

## 4. Configuration knobs (env vars, optional)

Add to `aeronex-api` env:
- `TWELVE_DATA_RETRY_MAX_ATTEMPTS` (default 5)
- `TWELVE_DATA_RETRY_BUDGET_MS` (default 5000)
- `TWELVE_DATA_RETRY_BASE_BACKOFF_MS` (default 250)

Read at module init in `twelve-data.ts`. Engineer can fall back to constants if env var parsing is too much scope for this PR.

---

## 5. Test Plan

### Unit tests (suggest adding to `twelve-data.spec.ts` or new file)

1. **Happy path** — fetch returns 200 → no retry, single credit recorded
2. **429 once, then 200** — fetch returns 429 then 200 → 1 retry, both credits recorded, `Retry-After` honoured
3. **429 with no Retry-After** — fetch returns 429 → backoff applied, then succeeds
4. **429 forever within budget** — fetch returns 429 every time → throws after 5 attempts within budget
5. **502/503/504 retry** — fetch returns 503 then 200 → retried
6. **4xx non-retryable** — fetch returns 401 → throws immediately, no retry
7. **Budget exhausted before retry** — Retry-After of 10s with budget of 5s → does NOT wait, breaks loop

### Cache test additions

1. **Fetcher throws, no cache** — `getOrFetch` rethrows
2. **Fetcher throws, fresh cache exists** — won't happen normally (fresh = return early) but safe
3. **Fetcher throws, stale cache within grace** — returns cached stale (existing behavior)
4. **Fetcher throws, expired cache exists** — NEW: returns cached value with `degraded: true`
5. **Fetcher throws, no cache at all** — rethrows (no degradation possible)

### Manual integration test (on Vercel preview)

1. Log in as Phase C-Test on a preview deploy
2. Open `/terminal`, refresh 20 times in 30 seconds
3. Expected: every refresh shows chart + watchlist successfully. Either fresh or `X-Provider-Reason: rate-limited-serving-stale` on some calls. **No 503s reach the client.**
4. Check Vercel logs for `[twelve-data] retry attempt=` lines — should see retries firing during burst windows
5. Open DevTools Network → response headers on `/api/quotes` and `/api/ohlc` — confirm `X-Provider-Reason` appears sometimes (during stress) and is absent otherwise

### Load test (optional but recommended before launch)

```bash
# 100 parallel page loads
for i in {1..100}; do
  curl -sS -o /dev/null -w "%{http_code}\n" \
    "https://app.rahmahbox.com/api/quotes?symbols=EURUSD" \
    -H "Cookie: ..." &
done | sort | uniq -c
```

Expected distribution:
- 95+ `200` responses
- 0-5 `503` responses (only if budget truly exhausts)
- No 429s ever (those are server-internal now)

---

## 6. Rollback

```bash
git revert <merge-sha>
git push origin main
```

Vercel auto-redeploys within ~60s. No data-loss risk; the cache is in-memory only.

---

## 7. Cost / latency tradeoffs

**Credit cost:**
- Each retry consumes a Twelve Data credit.
- Worst case: 5 attempts × 1 call = 5 credits per failed request.
- In practice: most 429s come during 1-2 second bursts; after that, the cache is warm and subsequent calls hit cache → 0 credits.
- Net effect: same or fewer credits than current state (because clients aren't constantly refreshing pages they thought broke).

**Latency cost:**
- Best case (200 first try): no change.
- 429 once with Retry-After=1: +1s latency on that call.
- All 5 retries: up to 5s per call.
- Cache stale serve: ~0ms (in-memory hit, no upstream).

**User-perceived effect:**
- Charts load reliably even during burst.
- Bid/Ask populates instead of staying `—`.
- Feed pill stays green during normal operation.
- Brief amber blip during burst, returns to green.

---

## 8. Acceptance Criteria

- [ ] `twelve-data.ts:fetchJson` has retry loop with 5 attempts, `Retry-After` respected, exponential backoff with jitter, 5-second budget cap
- [ ] `cache.ts:getOrFetch` returns `degraded: true` when fetcher throws but stale cache exists
- [ ] `/api/quotes`, `/api/ohlc`, `/api/symbols/lookup` set `X-Provider-Reason: rate-limited-serving-stale` header when `degraded: true`
- [ ] Vercel logs show `[twelve-data] retry attempt=…` lines during burst loads
- [ ] Unit tests added for all 7 retry scenarios + 5 cache scenarios
- [ ] Manual test: 20 refreshes in 30 seconds on `/terminal` → zero 503s reach client
- [ ] Smoke test still green
- [ ] No regression in `Twelve Data credential reference is not configured` or `Twelve Data returned an error` paths

---

## 9. Files Touched

- `aeronex-api/src/lib/market-data/providers/twelve-data.ts` — `fetchJson` rewritten with retry loop; constants added at top
- `aeronex-api/src/lib/market-data/cache.ts` — `getOrFetch` extended with degraded-stale fallback
- `aeronex-api/src/lib/market-data/service.ts` (or equivalent) — propagate `degraded` flag through to handlers
- `aeronex-api/src/app/api/quotes/route.ts` — set `X-Provider-Reason` header
- `aeronex-api/src/app/api/ohlc/route.ts` — set `X-Provider-Reason` header
- `aeronex-api/src/app/api/symbols/lookup/route.ts` — set `X-Provider-Reason` header
- New: `aeronex-api/src/lib/market-data/__tests__/twelve-data-retry.test.ts`
- New: `aeronex-api/src/lib/market-data/__tests__/cache-degraded.test.ts`

Total: 6 files modified, 2 files added. No schema changes. No new dependencies.

---

## 10. Open Questions / Future Work

1. **Centralized retry helper.** If FastForex or MT5 ever come online, factor the retry loop into a shared `retryFetch` utility instead of duplicating in each provider.

2. **Distributed cache.** Process-local cache is fine for now but on Vercel each lambda instance has its own. Adding Upstash Redis (already a dependency for ratelimit) as an optional shared cache would improve cross-instance cache hit rate without changing semantics.

3. **Telemetry / alerting.** Log lines are fine for ad-hoc inspection but a production app should pipe these into a metric so we can alert on "429 retry count > X / minute".

4. **Plan upgrade**, separately. Even with perfect retry logic, basic tier's 8 req/min and minute-aligned timestamps remain constraints. Grow tier ($49/mo) trivially solves both. Recommend revisiting after this lands.
