# TWELVE-ONLY HARD LOCK REPORT
Date: 2026-04-24

## Objective
Make Twelve Data the only permitted runtime market-data provider in strict production. Block the internal-simulated adapter, any null/legacy providerKey, and any silent fallback from serving production traffic.

## Implementation

### 1. Runtime-mode classifier (new)
[aeronex-api/src/lib/runtime-mode.ts](aeronex-api/src/lib/runtime-mode.ts)
- `isProdStrict()` → `NODE_ENV === "production"` AND `NEXTAUTH_URL` is **not** localhost/127.0.0.1.
- `TWELVE_ONLY_PROVIDER_KEY = "twelve-data"`.
- `isProviderAllowedInProd(key)` → `key === "twelve-data"`.

### 2. Runtime resolver hard-lock
[aeronex-api/src/lib/market-data/runtime.ts](aeronex-api/src/lib/market-data/runtime.ts)
- New error class `ProviderNotAllowedInProdError` with machine-readable `reason`:
  - `non-twelve-provider`
  - `simulated-fallback-blocked`
  - `no-binding`
  - `credential-missing`
- `getInternalSimulatedFallback()` now **throws** in strict production.
- `resolveConfiguredMarketDataRuntime()` now **throws** in strict production if:
  - the resolved binding is not `twelve-data`,
  - no binding exists,
  - the binding is not usable (disabled / missing credential),
  - the schema is unavailable (was: silent fallback to simulated).

### 3. Service-layer lock
[aeronex-api/src/lib/market-data/service.ts](aeronex-api/src/lib/market-data/service.ts)
- `getCanonicalQuotes`, `getCanonicalOHLC`, `getCanonicalSymbolResolutions` now re-throw in strict production instead of substituting the internal simulated adapter.
- `applySyntheticQuoteMovement` returns the input unchanged in strict production (no synthesised jitter on internal-source quotes).

### 4. Operator-visible error surface
[aeronex-api/src/lib/market-data/response.ts](aeronex-api/src/lib/market-data/response.ts)
- `marketDataDegradedResponse(error)` returns **503** with headers:
  - `X-Provider-Provenance: degraded`
  - `X-Provider-Key: <key>`
  - `X-Provider-Reason: <reason>`
  - `Retry-After: 15`
  - `Cache-Control: no-store`
- Wired into `/api/quotes`, `/api/ohlc`, `/api/symbols`. `/api/quotes/stream` already emits an `error` SSE event.

### 5. Control-plane locks (InfraOS)
- [aeronex-api/src/app/api/feed-providers/[id]/route.ts](aeronex-api/src/app/api/feed-providers/%5Bid%5D/route.ts)
  - PATCH rejects `providerKey` other than `twelve-data` in strict prod.
  - PATCH rejects enabling or activating any non-Twelve provider.
  - PATCH rejects `action: "failover"` — Twelve is the sole permitted provider.
- [aeronex-api/src/app/api/tenants/[id]/feed-bindings/route.ts](aeronex-api/src/app/api/tenants/%5Bid%5D/feed-bindings/route.ts)
  - POST rejects any PROD binding whose provider's `providerKey !== "twelve-data"`.
- [aeronex-api/src/app/api/tenants/[id]/feed-bindings/[providerId]/route.ts](aeronex-api/src/app/api/tenants/%5Bid%5D/feed-bindings/%5BproviderId%5D/route.ts)
  - DELETE refuses to remove the last PROD Twelve binding for a tenant (prevents stranding).

### 6. Startup guard
[aeronex-api/src/lib/env-guard.ts](aeronex-api/src/lib/env-guard.ts)
- Adds `TWELVE_DATA_API_KEY` to the required-in-production list.
- Adds `SEED_ALLOW_INSECURE_DEFAULTS=1` to the dangerous-flag fatal list.

### 7. Data normalisation
[aeronex-api/scripts/prod-provider-normalise.ts](aeronex-api/scripts/prod-provider-normalise.ts)
- Enabled `FP-TD1` (state=RUNNING, enabled=true).
- Backfilled `providerKey = "internal-simulated"` on legacy `FP-001..FP-005` (was NULL). This makes them **visible** to audit and **rejectable** by the hard lock (they can no longer be activated in prod via a blank-key PATCH).

## Negative-test evidence

[aeronex-api/scripts/twelve-only-negative-test.ts](aeronex-api/scripts/twelve-only-negative-test.ts) run under `NODE_ENV=production` + `NEXTAUTH_URL=https://trade.example.com`:

```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```

All 5 checks pass.

## Positive-test evidence (under localhost dev profile)

`scripts/audit-auth-probe.mjs`:

- `/api/quotes?symbols=EURUSD,XAUUSD` → 200, EURUSD bid=1.08738 (live Twelve price)
- `/api/feed-providers` (INFRAOS) → 200, Twelve Data row visible and now enabled
- `/api/tenants/BRK-1001/feed-bindings` → 200, default binding is FP-TD1 providerKey=twelve-data

## Classification

- Runtime provider lock: **FIXED** (Twelve-only in strict prod)
- Simulated fallback lock: **FIXED** (throws in strict prod)
- Synthetic jitter in prod: **FIXED** (no-op in strict prod)
- Non-Twelve control-plane mutations: **FIXED** (rejected in strict prod)
- Operator-visible degraded status: **FIXED** (`X-Provider-*` headers + 503)
- Data normalisation: **FIXED** (FP-TD1 enabled, legacy providerKey backfilled)
