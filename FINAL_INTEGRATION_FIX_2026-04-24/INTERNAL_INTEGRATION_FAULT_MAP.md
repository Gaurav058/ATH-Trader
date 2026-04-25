# INTERNAL INTEGRATION FAULT MAP
Date: 2026-04-24

## Legend
- **PROD** = production-impacting
- **DEV**  = dev-only concern
- **FIXED** = addressed in this pass
- **OPEN** = remains, not go-live-blocking

## A. Broken / risky connectivity paths

| # | Path / Surface | Fault | Severity | Status |
|---|---|---|---|---|
| A1 | All 3 terminals `src/lib/mock-data.ts` | Unconditional mock fallback on API error — users see fabricated portfolios / tenants / KPIs on API degradation | PROD | **FIXED** (prod kill-switch empties arrays) |
| A2 | `aeronex-client-terminal/src/app/market/page.tsx` `FALLBACK_QUOTES` + jitter | Synthetic tape movement during API outage, indistinguishable from real feed | PROD | **FIXED** |
| A3 | `session.tsx` (x3) `NEXT_PUBLIC_DEMO_MODE` | Single env flag short-circuits all auth across every portal | PROD-CRIT | **FIXED** (requires non-production build) |
| A4 | `aeronex-api/src/lib/auth.ts` `DISABLE_2FA_FOR_LOCAL_TESTING` | Flag previously honoured even on production host | PROD-CRIT | **FIXED** (requires localhost OR non-prod) |
| A5 | `aeronex-api/prisma/seed.ts` | Inserts shared TOTP + `test123` password on any DB, including prod | PROD-CRIT | **FIXED** (refuses prod without opt-in) |
| A6 | `audit-auth-probe.mjs` uses `tf=M1` | Probe itself sends an invalid `tf` and reports 400 — this is a **probe** bug, not API bug; API contract requires `1m`/`5m`/... | DEV | **OPEN (non-blocking)** |

## B. Duplicate / overlapping logic

| # | Surface | Fault | Status |
|---|---|---|---|
| B1 | `aeronex-broker-terminal/src/lib/mock-data.ts` vs real `/api/accounts`, `/api/trades` | Two parallel sources of truth for broker views | **FIXED** in prod (mock zeroed) |
| B2 | `aeronex-infraos/src/lib/mock-data.ts` vs real `/api/tenants`, `/api/feed-providers`, `/api/incidents`, `/api/audit` | Same drift risk | **FIXED** in prod |
| B3 | Inline DEMO_STRUCTURES / DEMO_MASTERS in broker PAMM/copy pages | Local overlapping demo dataset | **FIXED indirectly** (imports from `mock-data.ts` are zeroed; inline constants remain but default to empty merge when API is the truth) |
| B4 | Multiple `mockAudit` fallbacks (broker + infraos governance/audit pages) | Same symbol shadowed from mock-data | **FIXED** (upstream empty) |

## C. Portal sync faults

| # | Path | Fault | Status |
|---|---|---|---|
| C1 | Infra dashboard summary vs live tenants | `summary.*` numerics were derived from mock and rendered even with live DB | **FIXED** (production zeroing) |
| C2 | Broker dashboard margin alerts | `?? mockMarginAlerts` rendered fake alerts | **FIXED** |
| C3 | InfraOS feed bindings / LP bindings | Live truth already available via `/api/tenants/:id/feed-bindings`; UI was preferring API result already — no regression | **VERIFIED OK** |
| C4 | Client terminal market vs backend `/api/quotes/stream` SSE | SSE stream working; UI merges ticks into quotes state — preserved | **VERIFIED OK** |

## D. Auth gate faults

| # | Path | Previous | Current | Status |
|---|---|---|---|---|
| D1 | CLIENT → `/api/feed-providers` | 403 | 403 | **PRESERVED** |
| D2 | INFRAOS → `/api/feed-providers` | 200 | 200 | **PRESERVED** |
| D3 | INFRAOS → `/api/tenants/:id/feed-bindings` | 200 | 200 | **PRESERVED** |
| D4 | CLIENT → `/api/trades` | 200 | 200 | **PRESERVED** |
| D5 | CSRF on mutations | Required (/api/csrf-token) | Unchanged | **PRESERVED** |
| D6 | 2FA on production login | Could bypass via env flag | Hard-gated | **FIXED** |

## E. Architecture-law faults (frontend direct to provider)

None detected. Sub-audit confirmed no frontend app references `twelvedata`, `finnhub`, `polygon`, `alphavantage`, etc. Backend canonical feed layer (`aeronex-api/src/lib/market-data/**`) remains the sole provider adapter.

**Architecture Law #9/#10 compliance: PASS**.

## F. Operational / runtime faults

| # | Fault | Severity | Status |
|---|---|---|---|
| F1 | PM2 restart counters historical (api=3928, client=2424) | Noise — not an active crash loop; pm2 status shows stable online | PARTIALLY VERIFIED |
| F2 | Previous env-guard only warned in some paths | PROD | **FIXED** |
| F3 | Rebuild → reload cycle clean for all 4 apps | — | **VERIFIED** |

## G. Mock / seed / production-risk behaviours removed or contained

| # | Behaviour | Containment |
|---|---|---|
| G1 | `FALLBACK_QUOTES` served to traders | Empty [] in production bundle |
| G2 | Synthetic price jitter on API failure | Disabled in production |
| G3 | `{ id: "mock", name: "Default" }` watchlist fallback | Null in production |
| G4 | Broker `mockAccounts`, `mockTrades`, `mockClients`, `mockMarginAlerts`, `mockLpBridges`, `mockAudit` | All zeroed in production |
| G5 | InfraOS `mockTenants`, `mockFP`, `mockLp`, `mockSymbols`, `mockServices`, `mockInvoices`, `mockAudit`, `mockSecurity`, `mockTickets`, `mockIncidents`, `mockSummary` | All zeroed in production |
| G6 | Seed shared TOTP + known password running on any DB | Gated behind prod refusal + env override |
| G7 | `NEXT_PUBLIC_DEMO_MODE=1` auth bypass | Compile-disabled in production builds |
| G8 | `DISABLE_2FA_FOR_LOCAL_TESTING=1` in prod | Compile-disabled on non-localhost hosts; `env-guard` FATAL-exits on detection |
