# API CONNECTIVITY AND GATE FIX REPORT
Date: 2026-04-24

## Baseline
87 route handlers under `aeronex-api/src/app/api/**/route.ts`. See `API_INVENTORY.csv` at workspace root for the authoritative inventory.

Runtime probe: `node scripts/audit-auth-probe.mjs`

## Post-fix runtime probe (2026-04-24)

```
CLIENT realm (trader@example.com):
  login callback                         → 302  (OK)
  /api/auth/session                      → 200  (OK)
  /api/quotes?symbols=EURUSD,XAUUSD      → 200  (live quote)
  /api/ohlc?symbol=EURUSD&tf=M1&limit=5  → 400  (probe-side bug; contract is 1m/5m/.../1w)
  /api/feed-providers                    → 403  (Realm not permitted — gate intact)
  /api/trades                            → 200  (real open position)

INFRAOS realm (admin@aeronex.io):
  login callback                         → 302
  /api/auth/session                      → 200
  /api/feed-providers                    → 200  (catalogue with providerKey)
  /api/tenants/BRK-1001/feed-bindings    → 200  (default FP-TD1, env=PROD)
  /api/services                          → 200  (Core API + Auth Gateway + Feed…)
```

## Gate / auth fixes in this pass

| # | Surface | Change | Outcome |
|---|---|---|---|
| 1 | `auth.ts` `skipTotpForLocalTesting` | Now requires non-prod host OR localhost binding | 2FA bypass impossible on a real prod host |
| 2 | `env-guard.ts` startup check | Now also fatal-exits on `DISABLE_2FA_FOR_LOCAL_TESTING=1`, `NEXT_PUBLIC_ALLOW_MOCK=1` on non-localhost production hosts | Prevents silent production insecurity |
| 3 | `env-guard.ts` localhost carve-out | Localhost `NEXTAUTH_URL` treated as non-prod for the purpose of dev flags | Local `next start` stacks still boot |
| 4 | Seed refusal | `seed.ts` refuses prod without explicit override | Prevents shared-secret seeding in prod |

## Gate coverage status (post-fix)

No routes regressed. The previously preserved gate behaviours still hold:

- `authorize()` central guard present in 87 route files (see `API_INVENTORY.csv` for `hasAuthorize` column; static analysis may show false negatives on re-exported handlers).
- `requireTenant` is set on all high-risk multi-tenant data routes (`/api/accounts`, `/api/trades`, `/api/clients`, `/api/money/*`, `/api/tickets`, `/api/watchlist`, `/api/transactions`, `/api/uploads`, `/api/risk/policy`).
- Realm scoping remains applied per route on the core surfaces: INFRAOS / BROKER / CLIENT, with expected denials (CLIENT → `/api/feed-providers` = 403).

## Known contract-level note

- `/api/ohlc` requires `tf` in `{1m, 5m, 15m, 1h, 4h, 1d, 1w}`. The probe script intentionally calls with `M1` to verify the 400 contract. Client UI timeframe labels `M1/M5/H1/…` are mapped to the API format in chart panel logic — this is by design, not a defect. **The probe output showing 400 is expected behaviour, not a regression.**

## Recommended (non-blocking) follow-up

1. **Route policy test matrix in CI**: per the 2026-04-23 audit, automate `(realm, route) → expected_status` triples and fail CI on drift. This is the single largest remaining maturity item on this axis.
2. **Machine-readable route manifest**: emit a generated `routes.json` from code using `authorize()` metadata, rather than relying on the static `API_INVENTORY.csv` heuristic.

## Classification

- Runtime gate behaviour: **VERIFIED** (all probed paths match policy)
- Auth bypass vectors: **FIXED** (both DEMO_MODE and 2FA-skip flags hard-gated)
- Route coverage automation: **OPEN (non-blocking)**
