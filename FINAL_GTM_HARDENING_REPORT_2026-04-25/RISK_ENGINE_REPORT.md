# Risk Engine Report — 2026-04-25

## Module

`aeronex-api/src/lib/risk-engine.ts` — pure, dependency-free.

## Validators

| Rule | Block condition |
| --- | --- |
| `positive_volume` | `volume <= 0` or NaN |
| `positive_price` | `price <= 0` or non-finite |
| `max_notional` | `volume × price > maxNotionalPerOrder` |
| `max_leverage` | `leverage > maxLeverage` |
| `symbol_deny` | symbol ∈ `symbolDenyList` (case-insensitive) |
| `symbol_allow` | allow-list non-empty AND symbol ∉ allow-list |
| `session_window` | sessions defined AND submission outside any window |
| `news_blackout` | submission inside any blackout window |
| `margin_utilisation` | `(currentUsedMargin + orderMargin) / equity > maxMarginUtilisation` |

## Account State Simulator

`simulateAccountState(snapshot) → { OK | MARGIN_CALL | STOP_OUT, equity, marginLevelPct }`

- `equity = balance + floatingPnl`
- `marginLevelPct = (equity / usedMargin) × 100` (null when `usedMargin === 0`)
- Strict less-than thresholds: ML *exactly at* `marginCallLevelPct` stays OK.

## Tests

`tests/risk-engine.test.ts` — **46 tests, all passing**.

```
✓ tests/risk-engine.test.ts (46 tests) 14ms
Test Files  1 passed (1)
     Tests  46 passed (46)
```

## API Surface

`POST /api/risk/simulate` (authenticated, no side effects)

Request body:
```json
{
  "order":   { "symbol", "side", "volume", "price", "leverage", "accountEquity", "submittedAt?" },
  "policy":  { "maxNotionalPerOrder", "maxLeverage", "symbolAllowList", "symbolDenyList",
               "sessions", "newsBlackouts", "maxMarginUtilisation", "currentUsedMargin" },
  "account": { "balance", "floatingPnl", "usedMargin", "stopOutLevelPct", "marginCallLevelPct" }   /* optional */
}
```

Response:
```json
{
  "allowed": true,
  "checks": [ /* per-rule RiskCheck[] */ ],
  "blockedRules": [],
  "accountState": { "state": "OK", "equity": 10000, "marginLevelPct": 1000 }
}
```

## Coverage Summary

- **8 rules × multiple boundary cases** = 32 baseline tests
- **Composition tests** (runPreTradeChecks, isOrderAllowed, RiskBlockedError) = 4
- **Account-state simulator** = 7
- **Compound realistic scenarios** = 2 (multi-rule blocked; clean-pass)
- Total: **46 tests**, **0 failures**.

## Integration Path

The risk engine is a pure module. Wiring into the live order-placement code
path is a one-line `if (!isOrderAllowed(...)) throw new RiskBlockedError(...)`
at the top of the trade-create handler. Recommended for v1.0.1 hotfix once
broker-side policy UI is in place.
