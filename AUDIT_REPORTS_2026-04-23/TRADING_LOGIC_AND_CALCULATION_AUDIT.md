# TRADING LOGIC AND CALCULATION AUDIT

## Scope

Backend logic reviewed:
- src/lib/pricing.ts
- src/lib/margin.ts
- src/app/api/trades/route.ts
- src/app/api/trades/[id]/close/route.ts

## Findings

### 1) PnL ownership and side-aware pricing
Status: VERIFIED

Evidence:
- marketPriceFor(...) resolves side-correct bid/ask for open/close actions.
- computePnl(...) applies direction, volume, open/close, contract size.
- contractSizeFor(...) uses SymbolMaster first, with explicit fallback heuristics.

Risk note:
- Heuristic contract-size fallback can be wrong for edge symbols if SymbolMaster is incomplete.

### 2) Trade close lifecycle and ledger posting
Status: VERIFIED

Evidence:
- Close endpoint calculates realized PnL server-side.
- PnL posting uses recordTransaction(...) inside a DB transaction.
- Trade state updates (partial/full close) happen in same transactional path.

Risk note:
- If quote is missing, close path can fall back to openPrice (priceSource=fallback). This preserves continuity but can mask market-data outages during closure.

### 3) Margin recomputation and liquidation path
Status: PARTIALLY VERIFIED

Evidence:
- recomputeMargins(...) recalculates equity/freeMargin/marginLevel from floating PnL.
- Auto-liquidation closes worst trade and posts TRADE_PNL when enabled.
- Auto-freeze behavior exists for breach handling.

Risk note:
- Used margin approximation based on volume*openPrice/leverage is serviceable but should be validated against instrument-specific margin rules for all asset classes.

## Integrity Verdict

Server-side trade and PnL logic is one of the strongest areas in this codebase.

## Classification

VERIFIED (with targeted hardening items)

## Hardening Recommendations

1) Require SymbolMaster completeness for all tradable symbols
- Block trading on symbols without explicit contractSize metadata.

2) Tighten close-price fallback policy
- For production, fail-close or require explicit override when quote source is unavailable, rather than silently using openPrice.

3) Add deterministic math test suite
- Golden test vectors for BUY/SELL, partial closes, and cross-asset contract sizes.
