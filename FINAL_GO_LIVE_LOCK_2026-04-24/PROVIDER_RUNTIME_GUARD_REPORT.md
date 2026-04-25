# PROVIDER RUNTIME GUARD REPORT
Date: 2026-04-24

## What the guard does
The provider runtime guard is a pair of invariants enforced on every market-data request in strict production:

1. **Allowed providers**: the set is exactly `{ "twelve-data" }`.
2. **Simulated fallback**: hard-disabled — any attempt to invoke `getInternalSimulatedFallback()` throws `ProviderNotAllowedInProdError(reason="simulated-fallback-blocked")`.

The guard fires at three layers:

```
 ┌── Route handler (/api/quotes, /api/ohlc, /api/symbols) ─────────┐
 │   catch ProviderNotAllowedInProdError → 503 + X-Provider-*      │
 └─────────────────────────────────────────────────────────────────┘
                │
                ▼
 ┌── service.ts (getCanonicalQuotes / OHLC / SymbolResolutions) ───┐
 │   adapter call fails → in prod: re-throw (no simulated swap)    │
 └─────────────────────────────────────────────────────────────────┘
                │
                ▼
 ┌── runtime.ts resolveConfiguredMarketDataRuntime() ──────────────┐
 │   binding.providerKey !== "twelve-data"   → throw               │
 │   binding missing                          → throw              │
 │   binding unusable (disabled/no-cred)      → throw              │
 │   schema-drift error (fallback path)       → throw in prod      │
 └─────────────────────────────────────────────────────────────────┘
```

## Error taxonomy

`ProviderNotAllowedInProdError.reason`:

| reason | Cause |
|---|---|
| `non-twelve-provider` | Resolved binding's providerKey is not `twelve-data` |
| `simulated-fallback-blocked` | `getInternalSimulatedFallback()` invoked in prod, or unusable binding fell through to fallback path |
| `no-binding` | Tenant has no configured feed-binding |
| `credential-missing` | External provider binding has no resolvable credential |

## HTTP contract on failure

All three read routes (`/api/quotes`, `/api/ohlc`, `/api/symbols`) translate the error via [response.ts](../aeronex-api/src/lib/market-data/response.ts):

```
HTTP/1.1 503 Service Unavailable
X-Provider-Provenance: degraded
X-Provider-Key: <key>
X-Provider-Reason: non-twelve-provider | simulated-fallback-blocked | no-binding | credential-missing
Retry-After: 15
Cache-Control: no-store

{
  "error": "market-data-unavailable",
  "providerKey": "<key>",
  "reason": "<reason>",
  "message": "…"
}
```

`/api/quotes/stream` emits an SSE `error` event with the same message while keeping the socket open for retry-on-reconnect.

## Control-plane guards (the "can't arm" guard)

| Route | Production behaviour |
|---|---|
| `PATCH /api/feed-providers/:id` | Rejects `providerKey` other than `twelve-data` (400). Rejects enabling / activating any non-Twelve provider (400). Rejects `action=failover` (400). |
| `POST /api/tenants/:id/feed-bindings` | Rejects any PROD binding whose resolved provider.providerKey is not `twelve-data` (400). |
| `DELETE /api/tenants/:id/feed-bindings/:providerId` | Refuses to delete the last PROD Twelve binding for a tenant (400). |
| Startup `env-guard` | FATAL-exits if `TWELVE_DATA_API_KEY` is missing in strict prod. |

## Verification (both sides of the gate)

### Positive (dev localhost, live Twelve):
- `/api/quotes?symbols=EURUSD,XAUUSD` → 200, EURUSD bid=1.08738 (live Twelve price)
- `/api/tenants/BRK-1001/feed-bindings` → 200, default PROD binding is FP-TD1 providerKey=twelve-data
- FP-TD1 enabled=true, state=RUNNING

### Negative (simulated strict-prod env):
- `isProdStrict()` → true
- `isProviderAllowedInProd("internal-simulated")` → false
- `isProviderAllowedInProd("twelve-data")` → true
- `getInternalSimulatedFallback({})` → throws `ProviderNotAllowedInProdError(reason="simulated-fallback-blocked")`

Full output in [TWELVE_ONLY_LOCK_REPORT.md](TWELVE_ONLY_LOCK_REPORT.md#negative-test-evidence).

## Classification
- Runtime read path: **GUARDED**
- Control-plane write path: **GUARDED**
- Operator visibility on failure: **GUARDED** (`X-Provider-*` headers + 503 + retry)
- Startup safety: **GUARDED** (env-guard blocks boot on missing Twelve key / dangerous flags)
