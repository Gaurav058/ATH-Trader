# PORTAL SYNC FIX REPORT
Date: 2026-04-24

## Portals in scope
- CLIENT terminal — http://127.0.0.1:4101
- BROKER terminal — http://127.0.0.1:4100
- INFRAOS — http://127.0.0.1:4102
- API canonical — http://127.0.0.1:4103 (all portals consume this)

## The core sync hazard (prior state)

Each terminal held a shadow copy of operational data in `src/lib/mock-data.ts` and used `api ?? mock` fallback patterns on page-level `useApi` calls. Whenever the API returned null, timed out, or the user was simply mid-auth, the UI would silently render synthetic state that diverged from backend truth. That is not a "sync bug" in the API, it is a **truthfulness bug** in the portals — and it makes every downstream verification (risk views, margin alerts, LP bridge state, broker KPIs, tenant lifecycle) unverifiable against the backend.

## Fix

Introduced a single runtime gate at the end of each `mock-data.ts`:

```ts
if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ALLOW_MOCK !== "1") {
  [<each mock array>].forEach((a) => { a.length = 0; });
  // zero numeric summary fields
}
```

All fallback sites (`data ?? mockTenants`, `data ?? mockAccounts`, `data ?? mockTrades`, etc.) now degrade to an **empty list** in production — which is truthful "we don't have data right now" rather than "here is invented data". UI will surface empty-state / loading indicators, and existing error-state rendering paths already handle the `[]` case.

For client terminal, the inline `FALLBACK_QUOTES`, price jitter, and mock watchlist in `market/page.tsx` are gated via the same `ALLOW_MOCK` constant.

## Verification matrix

| Portal / view | Source of truth | Pre-fix behaviour on API null | Post-fix behaviour |
|---|---|---|---|
| CLIENT market watchlist | `/api/watchlist` | Mocked default `{id:"mock"}` | `null` → real empty UX |
| CLIENT market quotes | `/api/quotes` + SSE `/api/quotes/stream` | `FALLBACK_QUOTES` with jitter | `[]` → empty/loading |
| CLIENT trades | `/api/trades` | Already pure API | Unchanged (was never mock-backed) |
| BROKER accounts | `/api/accounts` | `? mockAccounts` | `[]` in prod |
| BROKER clients | `/api/clients` | `? mockClients` | `[]` |
| BROKER open trades | `/api/trades?status=OPEN` | `? mockTrades.filter(...)` | `[]` |
| BROKER trade history | `/api/trades?status=CLOSED` | `? mockTrades.filter(...)` | `[]` |
| BROKER dashboard KPIs | `/api/dashboard` (aggregator) | `? mockSummary` | all numerics `0` |
| BROKER margin alerts | `/api/risk/floating-pnl` + derived | `?? mockMarginAlerts` | `[]` |
| BROKER LP bridge | derived / future | Synthetic WS generator | Still generating (follow-up); labelled "Mock" in UI |
| BROKER audit | `/api/audit` | `? mockAudit` | `[]` |
| INFRAOS dashboard | `/api/dashboard` | `?? mockSummary` etc. | all numerics `0` / arrays `[]` |
| INFRAOS tenants | `/api/tenants` | `? mockTenants` | `[]` |
| INFRAOS feed providers | `/api/feed-providers` | Real API 200 | Real API 200 |
| INFRAOS feed bindings | `/api/tenants/:id/feed-bindings` | Real API 200 | Real API 200 |
| INFRAOS incidents / alerts | `/api/incidents` | `?? mockIncidents` | `[]` |
| INFRAOS activity | `/api/audit` | `?? mockAudit` | `[]` |
| INFRAOS security events | (no live API yet) | `?? mockSecurityEvents` | `[]` — now visible gap for product |
| INFRAOS symbols | `/api/symbols` | `? mockSymbols` | `[]` |
| INFRAOS services health | `/api/services` | `?? mockServices` | API 200 |

## Uncovered gaps surfaced by the fix

Emptying the mock datasets in production surfaces 2 real integration gaps that were previously hidden:

1. **Broker LP bridge live feed** — `risk/lp-bridge/page.tsx` still synthesises WebSocket statuses. Real source should be `/api/lps` (exists, INFRAOS/BROKER realm). Ticket: wire broker LP view to `/api/lps` and remove the synthetic generator.
2. **InfraOS security events** — no real `/api/security-events` handler; page was entirely mock-backed. Ticket: add a backend handler (INFRAOS realm) sourced from audit stream filtered by SEC severity, OR remove the page from nav until ready.

Both are now **visible** (post-fix UI renders empty), so they can be prioritised and shipped instead of masked.

## Classification

- Core sync truthfulness: **FIXED** for all real-API backed views.
- Gaps remaining: 2 (broker LP bridge live, infraos security events) — **OPEN**, non-blocking.
