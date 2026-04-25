# PROD TRUTHFULNESS VALIDATION
Date: 2026-04-24

## Definition
"Production is truthful" means: a user in a strict-prod deployment can never be shown a synthesised, cached, mocked, or simulated market value as if it were live — and the system loudly reports "degraded" when live data cannot be served.

## Surfaces audited

### 1. Backend market-data service
| Function | Dev behaviour | Strict-prod behaviour |
|---|---|---|
| `getCanonicalQuotes` | Falls back to internal-simulated | **Re-throws** `ProviderNotAllowedInProdError` |
| `getCanonicalOHLC` | Falls back to internal-simulated | **Re-throws** |
| `getCanonicalSymbolResolutions` | Falls back to internal-simulated | **Re-throws** |
| `applySyntheticQuoteMovement` | Adds small jitter for idle internal ticks | **Returns unchanged** (no synthetic jitter in prod) |
| `getInternalSimulatedFallback` | Returns simulated adapter | **Throws** |

Source: [aeronex-api/src/lib/market-data/service.ts](../aeronex-api/src/lib/market-data/service.ts), [runtime.ts](../aeronex-api/src/lib/market-data/runtime.ts).

### 2. API response envelope
- `/api/quotes`, `/api/ohlc`, `/api/symbols` on failure → 503 with:
  - `X-Provider-Provenance: degraded`
  - `X-Provider-Key: <key>`
  - `X-Provider-Reason: <reason>`
  - `Retry-After: 15`
- On success, responses carry the real provider key so a sampling audit can prove provenance.

### 3. Client Terminal — market page
[aeronex-client-terminal/src/app/market/page.tsx](../aeronex-client-terminal/src/app/market/page.tsx)

- Previously: "Offline · synthetic tick" badge shown regardless of `ALLOW_MOCK`.
- Now:
  - When `!ALLOW_MOCK && !live` → **"Market data degraded — retrying…"** + visible **Retry** button.
  - When `ALLOW_MOCK` (explicit dev opt-in) → legacy "Offline · synthetic tick" label retained.
- `NEXT_PUBLIC_ALLOW_MOCK` is added to the `env-guard` dangerous-flag list → API refuses to boot if mock is enabled in strict prod.

### 4. Client Terminal — trading terminal page
`isMockMode` / `ALLOW_MOCK` gated throughout. Uses the canonical `/api/quotes` stream. No client-side price synthesis.

### 5. Env kill-switches (all fatal in strict prod)

[aeronex-api/src/lib/env-guard.ts](../aeronex-api/src/lib/env-guard.ts):

- `NEXT_PUBLIC_DEMO_MODE=1` → FATAL
- `DISABLE_2FA_FOR_LOCAL_TESTING=1` → FATAL
- `NEXT_PUBLIC_ALLOW_MOCK=1` → FATAL
- `SEED_ALLOW_INSECURE_DEFAULTS=1` → FATAL
- missing `TWELVE_DATA_API_KEY` → FATAL
- missing `NEXTAUTH_SECRET` / `DATABASE_URL` → FATAL

## Evidence

### Build
```
aeronex-api           → npx next build → OK (Next 15.0.3)
aeronex-client-terminal → npx next build → OK
```

### Runtime (PM2)
```
aeronex-api       online   restarts=3929
aeronex-client    online   restarts=2425
aeronex-broker    online
aeronex-infraos   online
HTTP smoke: api 200, broker 200, client 200, infraos 200
```

### End-to-end probe (`scripts/audit-auth-probe.mjs`)
- CLIENT realm: login 302, session 200, `/api/quotes` 200, `/api/trades` 200 (real order `T-20260423-259215` EURUSD SELL 0.1 @ 1.08738), `/api/feed-providers` 403.
- INFRAOS realm: login 302, `/api/feed-providers` 200, `/api/tenants/BRK-1001/feed-bindings` 200, `/api/services` 200.
- Live prices observed: EURUSD bid=1.08738, XAUUSD bid=2344.03216 (Twelve Data).

### Negative tests (`scripts/twelve-only-negative-test.ts`)
```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```

### Seed refusal
```
PS> $env:NODE_ENV="production"; npx tsx prisma/seed.ts
[SEED FATAL] Refusing to run against a production database with insecure defaults.
```

## Out of scope (still synthetic — documented, not blocking go-live for trading)
- **LP bridge** status board in InfraOS: synthetic heartbeat generator.
- **InfraOS security events feed**: synthetic event stream.
Both are operator-visible surfaces that do not feed trader pricing or accounting and are clearly labelled. Must be tracked separately.

## Classification
- Trader-facing pricing & OHLC: **TRUTHFUL** in strict prod (Twelve-only, degraded-503 on failure).
- Trader-facing UI: **TRUTHFUL** (degraded banner replaces "synthetic tick").
- Seed / demo / mock kill-switches: **ENFORCED** at boot.
- Operator surfaces (LP bridge, security events): **SYNTHETIC** (documented, non-trading).
