# Current Data State Report — Pre-Reset Snapshot
**Generated:** 2026-04-25 (localhost/UAT, PM2 stack)
**DB:** `postgresql://aeronex_app@localhost:5432/aeronex` (schema: public)

## Executive Inventory (Pre-Reset)

| Model                | Count | Classification                        |
|----------------------|------:|---------------------------------------|
| users                | 8     | REAL AND CORRECT (keep)               |
| sessions             | 0     | EMPTY AND CORRECT                     |
| loginEvents          | 659   | REAL BUT STALE — demo clutter         |
| tenants              | 14    | MISLEADING — 13 are QA/test leftovers |
| clients              | 8     | REAL BUT STALE                        |
| kycSubmissions       | 2     | REAL BUT STALE (demo)                 |
| accounts             | 3     | REAL (balances stale after trade wipe)|
| accountGroups        | 5     | REAL                                  |
| trades               | 57 (8 open) | MISLEADING — all demo              |
| invoices             | 9     | REAL BUT STALE                        |
| supportTickets       | 21    | MISLEADING — demo / QA noise          |
| notices              | 5     | REAL BUT STALE                        |
| feedProviders        | 6     | REAL (keep)                           |
| tenantFeedBindings   | 1     | REAL AND CORRECT (`BRK-1001 → FP-TD1`)|
| liquidityProviders   | 9     | MIXED — 3 are `LP-TEST-*` / `LP-AUDIT-*` orphans |
| tenantLPBindings     | 5     | MIXED — 4 point to tenants being removed |
| symbolMaster         | 17    | REAL AND CORRECT (keep)               |
| auditEntries         | 342   | MISLEADING — demo activity            |
| securityEvents       | 5     | REAL BUT STALE                        |
| incidents            | 3     | MISLEADING — seeded demo incidents    |
| deposits             | 21    | MISLEADING — demo finance             |
| withdrawals          | 2     | MISLEADING — demo                     |
| internalTransfers    | 3     | MISLEADING — demo                     |
| transactions         | 66    | MISLEADING — demo ledger              |
| quotes               | 17    | REAL BUT STALE (cached snapshots)     |
| watchlists           | 3     | REAL BUT STALE                        |
| features             | 12    | REAL AND CORRECT (keep)               |
| tenantFeatures       | 6     | REAL (1 bound to kept tenant)         |

## Observed Tenants (before)
14 tenants; only `BRK-1001 Halcyon Markets` (PROD, LIVE) is launch-relevant. Others: `BRK-1002 NovaTrust FX`, `BRK-1003 Meridian Capital`, `BRK-1004 Coastline Prime`, `BRK-1005 Aegis Global`, `BRK-1006 Orbital FX`, `BRK-1007 Sentinel Trade (SUSPENDED)`, `BRK-0909 QuantFx`, `BRK-1021 neon`, `BRK-7777 SignOff Test 2`, `BRK-9999 Test Import`, `BRK-10007 zerithfx`, `BRK-99999 Test Broker`, `BRK-77777 VerifyFix` — all QA/test lifecycle rows or stale onboarding.

## Observed Feed Providers
- `FP-TD1` Twelve Data — **only provider with live credential hook** (production law)
- `FP-001/002/003/004/005` — all `providerKey = internal-simulated`, with hardcoded synthetic telemetry (`uptimePct=99.98`, `symbols=842`, etc.). Misleading pre-reset.

## Open Incidents (before)
| ID | Title | Severity | Status |
|----|-------|---------:|--------|
| INC-4410 | Payment Webhook Bus lag | SEV3 | INVESTIGATING |
| INC-4411 | Feed Aggregator tick delay spike | SEV2 | INVESTIGATING |
| INC-4409 | Chart Service latency on XAUUSD | SEV3 | MITIGATED |

All three are seeded demo incidents; no real operational basis.

## Known Screen-Level Risks Before Reset
- InfraOS `/services` — uses hardcoded `uptime30` constants in `aeronex-api/src/app/api/services/route.ts` (99.97, 99.99, …). Real DB/provider checks exist but uptime percentages are synthetic.
- Broker governance / feed bridge — synthetic latency/uptime on 5 providers.
- Client `account summary` — balances/equity/freeMargin non-zero but with no trades or transactions backing them (post-reset will normalize).
- Client `open trades` — 8 rows, all seed demo.
- `loginEvents` log — 659 rows including multiple `BAD_PASSWORD` entries from earlier validation runs → clutters Security page.
