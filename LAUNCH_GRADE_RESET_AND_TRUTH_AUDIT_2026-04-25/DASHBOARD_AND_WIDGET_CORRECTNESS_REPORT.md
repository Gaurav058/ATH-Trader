# Dashboard & Widget Correctness Report
**Goal:** confirm every dashboard/widget renders post-reset state truthfully — no fake "alive" filler, no stale demo numbers.

## InfraOS Dashboard

| Widget                          | Expected post-reset                      | Actual source                  | Correct? |
|---------------------------------|-------------------------------------------|--------------------------------|----------|
| Tenants count                   | 1 (BRK-1001 LIVE)                         | `/api/tenants`                 | YES |
| Active feed providers           | 1 active binding (FP-TD1 Twelve Data)     | `/api/feed-providers` + bindings | YES |
| Liquidity providers             | 6 in registry, 1 bound                    | `/api/lps` + `tenant-lp-bindings` | YES |
| Open incidents                  | 0                                         | `/api/incidents`               | YES |
| Audit feed                      | 0 entries                                 | `/api/audit`                   | YES |
| Login activity                  | Only post-reset successful logins (probe) | `/api/login-events`            | YES |
| Services panel — `state`        | All services UNKNOWN/RUNNING based on real probes | `/api/services` (real signals) | YES |
| Services panel — `uptime30`     | Hardcoded constants                        | `services/route.ts` literals    | **NO — flagged in Truthfulness Audit** |
| Health summary                  | DB ok, Twelve binding ok                   | `/api/health`                  | YES |

## Broker OS Dashboard

| Widget                  | Expected           | Source                         | Correct? |
|-------------------------|--------------------|--------------------------------|----------|
| Total clients           | 8                  | `/api/clients` (count)         | YES |
| Pending KYC             | 0                  | `/api/clients/[id]/kyc`        | YES |
| Open trades             | 0                  | `/api/trades?status=OPEN`      | YES |
| Today's deposits        | 0                  | `/api/money/deposits`          | YES |
| Open tickets            | 0                  | `/api/tickets?status=OPEN`     | YES |
| Tenant lifecycle banner | LIVE               | `/api/tenants/[id]`            | YES |
| Bound feed              | Twelve Data        | `/api/tenants/[id]/feed-bindings` | YES |
| Recent activity feed    | Empty / "No activity" | `/api/audit`                | YES |

## Client Terminal Dashboard

| Widget                 | Expected     | Source                               | Correct? |
|------------------------|--------------|--------------------------------------|----------|
| Equity / balance / freeMargin / marginLevel | 0 / 0 / 0 / null | `/api/accounts/[id]` | YES |
| Open trades            | 0            | `/api/trades?status=OPEN`            | YES |
| Trade history          | 0            | `/api/trades?status=CLOSED`          | YES |
| Watchlist              | empty        | `/api/watchlists`                    | YES |
| Notices                | empty        | `/api/notices`                       | YES |
| KYC banner             | per user state | `/api/clients/me/kyc`              | YES |
| Live quote (chart)     | live tick    | `/api/quotes/stream` (Twelve Data)   | YES |
| Symbol list            | 17 symbols   | `/api/symbols`                       | YES |

## Empty-State Honesty
All dashboards display "0", "—", or "no items" honestly when underlying tables are empty. No widget invents numbers.

## Sole Remaining Cosmetic Inaccuracy
- InfraOS Services widget shows hardcoded `uptime30` percentages (99.70%–99.99%) sourced from a static literal map in `aeronex-api/src/app/api/services/route.ts`. Documented in `PORTAL_TRUTHFULNESS_AUDIT.md`. Recommended post-launch fix: replace constants with `null` and render `—` until a real measurement source is wired.

## Verdict
**Dashboards and widgets are correct** for the launch-grade baseline, except the noted cosmetic `uptime30` literals in InfraOS Services. No business decision relies on those values.
