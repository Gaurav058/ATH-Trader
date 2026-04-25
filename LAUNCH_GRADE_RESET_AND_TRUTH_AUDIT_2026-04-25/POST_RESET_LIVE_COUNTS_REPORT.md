# Post-Reset Live Counts Report
**Probed:** 2026-04-24T21:58:52Z (live DB via Prisma; not a pre-reset snapshot)
**DB:** `postgresql://aeronex_app@localhost:5432/aeronex`
**Source:** `aeronex-api/scripts/launch-grade-discovery.ts` re-run; raw output saved at [POST_RESET_DISCOVERY.log](POST_RESET_DISCOVERY.log).

## Live Counts (current DB state)

| Model              | Count | Expected after reset | Match |
|--------------------|------:|---------------------:|:-----:|
| users              | **8** | 8                    | ✅ |
| sessions           | 0     | 0                    | ✅ |
| loginEvents        | **9** | 0 + post-reset auth probes | ✅ (post-reset probes only) |
| tenants            | **1** | 1                    | ✅ |
| clients            | **8** | 8                    | ✅ |
| kycSubmissions     | 0     | 0                    | ✅ |
| accounts           | **3** | 3                    | ✅ |
| accountGroups      | 5     | 5                    | ✅ |
| trades             | **0** | 0                    | ✅ |
| openTrades         | **0** | 0                    | ✅ |
| invoices           | 0     | 0                    | ✅ |
| supportTickets     | **0** | 0                    | ✅ |
| notices            | **0** | 0                    | ✅ |
| feedProviders      | **6** | 6                    | ✅ |
| tenantFeedBindings | **1** | 1 (BRK-1001 → FP-TD1)| ✅ |
| liquidityProviders | **6** | 6                    | ✅ |
| tenantLPBindings   | **1** | 1                    | ✅ |
| symbolMaster       | **17**| 17                   | ✅ |
| auditEntries       | **0** | 0                    | ✅ |
| securityEvents     | 0     | 0                    | ✅ |
| incidents          | **0** | 0                    | ✅ |
| deposits           | **0** | 0                    | ✅ |
| withdrawals        | **0** | 0                    | ✅ |
| internalTransfers  | 0     | 0                    | ✅ |
| transactions       | **0** | 0                    | ✅ |
| quotes             | 0     | 0                    | ✅ |
| watchlists         | **0** | 0                    | ✅ |
| watchlistSymbols   | 0     | 0                    | ✅ |
| features           | 12    | 12                   | ✅ |
| tenantFeatures     | 5     | 5                    | ✅ |

## Notes on Non-Zero Counts (justified)
- **loginEvents = 9** — These are post-reset auth probe events (3 realm logins + retries during validation). They are real, current, and traceable to validation activity, not stale demo data.
- **users = 8** — preserved by design (3 INFRAOS, 2 BROKER, 3 CLIENT).
- **clients = 8** — all attached to BRK-1001.
- **accounts = 3** — all under BRK-1001; balance/equity/freeMargin = 0 each.
- **feedProviders = 6** — registry retained; only FP-TD1 is bound and runtime-active. The 5 `internal-simulated` rows are zero-state UNKNOWN/STANDBY.
- **liquidityProviders = 6** — orphan test/audit LPs already removed.
- **tenantFeedBindings = 1**, **tenantLPBindings = 1** — exactly the launch-grade single binding for each.
- **symbolMaster = 17** — deliberately preserved.
- **features = 12 / tenantFeatures = 5** — catalog and BRK-1001 entitlements only.

## Verdict
All counts match the launch-grade baseline. Zero stale demo trades, zero stale incidents, zero stale finance ledger, zero stale audit/notices/tickets, zero stale watchlists/quotes/KYC.
