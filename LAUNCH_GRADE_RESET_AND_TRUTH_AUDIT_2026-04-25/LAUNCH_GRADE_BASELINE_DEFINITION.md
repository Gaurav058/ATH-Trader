# Launch-Grade Baseline Definition — localhost / UAT
**Scope:** ATH Trader stack on localhost (ports 4100/4101/4102/4103).
**Intent:** A day-1 broker SaaS launch environment — no demo clutter, no synthetic noise, no stale history.

## Auth / Identity (KEEP, do not wipe)
| Role           | Email                      | Realm   | Tenant    | Password (local) |
|----------------|----------------------------|---------|-----------|------------------|
| Provider Admin | admin@aeronex.io           | INFRAOS | —         | `ChangeMe-InfraAdmin-99!` |
| Provider Support | support@aeronex.io       | INFRAOS | —         | `ChangeMe-Support-99!` |
| Provider Security| security@aeronex.io      | INFRAOS | —         | `ChangeMe-Security-99!` |
| Broker Admin   | admin@halcyonfx.com        | BROKER  | BRK-1001  | `ChangeMe-BrokerAdmin-99!` |
| Broker Manager | manager@halcyonfx.com      | BROKER  | BRK-1001  | `ChangeMe-BrokerMgr-99!`  |
| Trader         | trader@example.com         | CLIENT  | BRK-1001  | `ChangeMe-Trader-99!`     |
| Trader         | jhon@example.com           | CLIENT  | BRK-1001  | `ChangeMe-Jhon-99!`       |
| Trader         | raj@gmail.com              | CLIENT  | BRK-1001  | `ChangeMe-Raj-99!`        |

2FA bypass enforced by `DISABLE_2FA_FOR_LOCAL_TESTING=1` (localhost-only, `twoFactorEnabled=false` on all rows).

## Tenancy (KEEP)
| Tenant ID | Name              | Env  | Lifecycle | Status |
|-----------|-------------------|------|-----------|--------|
| BRK-1001  | Halcyon Markets   | PROD | LIVE      | (launch tenant) |

All other 13 tenants removed — QA/test rows.

## Feed Providers (KEEP)
| ID     | Name                  | providerKey         | Notes |
|--------|-----------------------|---------------------|-------|
| FP-TD1 | Twelve Data           | (bound)             | **Production provider** — sole binding for BRK-1001 |
| FP-001 | OneZero Feed Core     | internal-simulated  | Fallback (not bound) |
| FP-002 | PrimeXM Stream        | internal-simulated  | Fallback |
| FP-003 | Integral OCX Backup   | internal-simulated  | Fallback |
| FP-004 | Cboe FX Cold          | internal-simulated  | Fallback |
| FP-005 | Barchart Reference    | internal-simulated  | Fallback |

Synthetic telemetry (`latencyMs`, `uptimePct`, `symbols`, `qualityScore`) normalized to zero / `UNKNOWN` on all `internal-simulated` providers so dashboards no longer show fake 99.98% uptime when no real telemetry exists. Twelve Data metrics left untouched (already zero + RUNNING).

## Tenant Feed Binding (KEEP)
`BRK-1001 → FP-TD1 (Twelve Data)` — the single truthful production binding (Twelve-only law).

## Liquidity Providers (CLEANED)
Kept: LP-01 FXMarketNet Prime · LP-02 PrimeFX Liquidity · LP-03 CoreDepth Aggregator · LP-04 TrueEight Execution · LP-05 Harbor REST Gateway · LP-09 twelve feed provider.
Removed: LP-TEST-01, LP-AUDIT-1776557040848, LP-AUDIT-1776557137454 (orphan QA rows).

## Tenant LP Bindings
Cascade-removed with their parent tenants. Only `BRK-1001 → LP-01` remains (the launch binding).

## Symbols (KEEP)
17 rows in `SymbolMaster`, all `ACTIVE`.

## Features (KEEP)
All 12 `Feature` rows and the 5 `TenantFeature` rows attached to BRK-1001.

## Operational Data (EMPTY on launch day)
| Domain | Count after reset |
|--------|-----:|
| Trades | 0 |
| Invoices | 0 |
| Deposits / Withdrawals / Transfers / Transactions | 0 |
| Support Tickets / Notices | 0 |
| Incidents / Security Events | 0 |
| Audit Entries / Login Events | 0 |
| Quotes (cached) / Watchlists | 0 |
| KYC Submissions | 0 |

## Accounts
3 accounts retained (ACC-100045, ACC-GPTKMY, ACC-PJ4BBW) — normalized to zero balance / zero equity / zero free margin. Any future movement must come from real deposits + trades.

## Non-Negotiable Preserved
- Backend-canonical feed architecture intact.
- Realm boundaries (INFRAOS / BROKER / CLIENT) intact.
- Localhost-only 2FA bypass logic unchanged.
- Twelve-only production provider law intact.
- No seeded mock transactions, no fake dashboards.
- Production safety rails unchanged.
