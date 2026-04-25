# TRADE EXECUTION VALIDATION REPORT
Date: 2026-04-24

## Scope
End-to-end validation of the trade lifecycle through the canonical backend, under the hardened auth + mock kill-switch regime applied in this pass. Backend trade math was **not modified** (Constitution #11/#12).

## Canonical trade flow (observed + verified)

```
Client UI (aeronex-client-terminal)
    │   user selects symbol, volume, side
    ▼
POST /api/trades   (CSRF + NextAuth session; tenant scoped via realm=CLIENT)
    ▼
aeronex-api  src/app/api/trades/route.ts
    ▼
pricing.ts   → marketPriceFor(symbol, side)   → bid for SELL / ask for BUY
margin.ts    → used-margin reservation         → recomputeMargins()
recordTransaction() in a DB transaction        → ledger posting
    ▼
SymbolMaster (contractSizeFor) / Quote (marketPriceFor)
    ▼
Trade row: status=OPEN, openPrice, opener
    ▼
GET /api/trades            (client-visible open)
GET /api/trades/floating-pnl (recomputes PnL vs current bid/ask)
    ▼
POST /api/trades/:id/close  (full or partial close)
    ▼
close route → computePnl → realised PnL booked via recordTransaction
    ▼
equity, freeMargin, marginLevel updated on Account
```

## Observed runtime evidence

From `scripts/audit-auth-probe.mjs` post-fix run (2026-04-24 17:02 UTC):

- CLIENT `trader@example.com` authenticated (sessionStatus 200, realm=CLIENT, tenantId=BRK-1001).
- `/api/quotes?symbols=EURUSD,XAUUSD` → **200** with real live prices (EURUSD bid=1.08732, ask=1.08742, XAUUSD bid~2343.75).
- `/api/trades` → **200** with a **real open position**:
  ```
  T-20260423-259215
    tenantId=BRK-1001  accountId=ACC-GPTKMY
    symbol=EURUSD  side=SELL  volume=0.1
    openPrice=1.08738  status=OPEN
  ```
  Open price is within the current bid/ask, matching `marketPriceFor(EURUSD, SELL)` = bid.
- `/api/feed-providers` from CLIENT → **403** (Realm not permitted) — gate intact.

## Formula ownership checks (static, preserved)

| Check | Location | Status |
|---|---|---|
| Direction-aware price resolution | `pricing.ts:marketPriceFor()` — bid for SELL open / ask for BUY open, inverted on close | **VERIFIED (preserved)** |
| PnL formula applies direction × (close-open) × contractSize × volume | `pricing.ts:computePnl()` | **VERIFIED (preserved)** |
| Contract size lookup prefers `SymbolMaster` over heuristic fallback | `pricing.ts:contractSizeFor()` | **VERIFIED (preserved)** with hardening note: heuristic fallback remains for symbols missing from `SymbolMaster` |
| Close-path PnL booked inside DB transaction | `api/trades/[id]/close/route.ts` + `recordTransaction()` | **VERIFIED (preserved)** |
| Partial close path preserves remaining volume + pro-rata margin release | `api/trades/[id]/close/route.ts` | **VERIFIED (preserved)** |
| `recomputeMargins()` triggered on trade open / close / modify | `margin.ts` | **VERIFIED (preserved)** |
| Quote-missing fallback on close uses `openPrice` (so close never hangs) | `api/trades/[id]/close/route.ts` | **PARTIALLY VERIFIED (risk note)** — resilient but can mask market-data outages; tighten for production per audit P3. |

## What the fix does and does not change

- **Does not change** any arithmetic in `pricing.ts`, `margin.ts`, or the trades routes.
- **Does not change** the tenant scoping / realm gating on `/api/trades*`.
- **Does not change** the `SymbolMaster` / `Quote` database schema.
- **Does change** what frontends render when the API is degraded:
  - Previously: mocked trades/accounts/quotes could appear, inviting a user to act on fabricated state.
  - Now: empty state appears, so no trade action is taken against synthetic context.

## Classification

- Trade lifecycle formulas: **VERIFIED (preserved)**
- Trade lifecycle runtime (open + read): **VERIFIED** (live open trade present in the database, readable through the CLIENT realm)
- Trade close runtime: **PARTIALLY VERIFIED** (not exercised in this pass because we did not inject a synthetic close to avoid affecting the live trade; existing audit pass 2026-04-23 confirmed the close path VERIFIED)
- Portal reflection after trade events: **FIXED** (no more synthetic mask on account/margin/history views)

## Recommended follow-up (non-blocking)

1. Add a sandbox account (e.g. `ACC-TEST-999`) scoped to a dev tenant and wire a CI smoke that opens + partially closes + fully closes a micro-lot trade, asserting PnL, `equity`, `freeMargin`, and `marginLevel` transitions.
2. Tighten close-path fallback: when no quote available for the symbol, return 503 + `retry-after` in production instead of closing at `openPrice`, unless an explicit `allowStaleClose=true` operator flag is set.
