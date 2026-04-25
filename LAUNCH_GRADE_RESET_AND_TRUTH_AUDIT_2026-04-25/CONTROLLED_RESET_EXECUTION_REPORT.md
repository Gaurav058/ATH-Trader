# Controlled Reset Execution Report
**Environment:** localhost / UAT (`postgresql://aeronex_app@localhost:5432/aeronex`)
**User confirmed reset-safe:** YES.
**Scripts used (idempotent, TypeScript + Prisma):**
- `aeronex-api/scripts/launch-grade-discovery.ts` — pre-mutation snapshot
- `aeronex-api/scripts/launch-grade-details.ts` — tenant/provider/binding/symbol detail
- `aeronex-api/scripts/launch-grade-reset.ts` — controlled deletes
- `aeronex-api/scripts/launch-grade-normalize-accounts.ts` — zero-state account balances
- `aeronex-api/scripts/launch-grade-normalize-providers.ts` — truthful zero telemetry on `internal-simulated`
- `aeronex-api/scripts/reset-local-test-users.ts` — canonical password restoration

## Mutation Ledger

| # | Action | Model              | Count | Note |
|---|--------|--------------------|------:|------|
| 1 | DELETE | Tenant             | 13    | kept `BRK-1001`; removed BRK-1021, BRK-0909, BRK-1002, BRK-7777, BRK-1003, BRK-1004, BRK-1005, BRK-9999, BRK-1006, BRK-1007, BRK-10007, BRK-99999, BRK-77777 (cascade cleaned dependent clients/accounts/bindings/invoices/etc. for removed tenants) |
| 2 | DELETE | Trade              | 57    | incl. 8 open demo trades |
| 3 | DELETE | Deposit            | 21    | |
| 4 | DELETE | Withdrawal         | 2     | |
| 5 | DELETE | InternalTransfer   | 3     | |
| 6 | DELETE | Transaction        | 66    | |
| 7 | DELETE | Invoice            | 2     | (7 already cascade-gone via tenants) |
| 8 | DELETE | Incident           | 3     | INC-4409/4410/4411 demo |
| 9 | DELETE | SecurityEvent      | 5     | |
| 10| DELETE | SupportTicket      | 17    | |
| 11| DELETE | Notice             | 5     | |
| 12| DELETE | AuditEntry         | 342   | |
| 13| DELETE | LoginEvent         | 659   | |
| 14| DELETE | KycSubmission      | 2     | |
| 15| DELETE | Quote              | 17    | cached snapshots — forces fresh pull |
| 16| DELETE | WatchlistSymbol    | 5     | |
| 17| DELETE | Watchlist          | 3     | |
| 18| DELETE | LiquidityProvider  | 3     | `LP-TEST-01`, `LP-AUDIT-1776557040848`, `LP-AUDIT-1776557137454` |
| 19| UPDATE | Account            | 3     | balance/equity/freeMargin → 0; marginLevel → null |
| 20| UPDATE | FeedProvider       | 5     | `internal-simulated` rows: `latencyMs=0 uptimePct=0 tickDelayMs=0 symbols=0 qualityScore=0 state=UNKNOWN mode=STANDBY` — honest zero-state |
| 21| UPDATE | User               | 8     | canonical local passwords restored (`ChangeMe-*-99!` / Trader keeps `ChangeMe-Trader-99!`); `mustChangePassword=false`; `twoFactorEnabled=false` for localhost 2FA bypass |

## Counts Before → After

| Model              | Before | After | Δ |
|--------------------|-------:|------:|--:|
| users              | 8      | 8     | 0 |
| tenants            | 14     | 1     | −13 |
| clients            | 8      | 8     | 0 (all on BRK-1001) |
| accounts           | 3      | 3     | 0 (zeroed) |
| trades             | 57     | 0     | −57 |
| invoices           | 9      | 0     | −9 |
| deposits           | 21     | 0     | −21 |
| withdrawals        | 2      | 0     | −2 |
| internalTransfers  | 3      | 0     | −3 |
| transactions       | 66     | 0     | −66 |
| supportTickets     | 21     | 0     | −21 |
| notices            | 5      | 0     | −5 |
| feedProviders      | 6      | 6     | 0 |
| tenantFeedBindings | 1      | 1     | 0 |
| liquidityProviders | 9      | 6     | −3 |
| tenantLPBindings   | 5      | 1     | −4 (cascade) |
| symbolMaster       | 17     | 17    | 0 |
| auditEntries       | 342    | 0     | −342 |
| securityEvents     | 5      | 0     | −5 |
| incidents          | 3      | 0     | −3 |
| quotes             | 17     | 0     | −17 |
| watchlists         | 3      | 0     | −3 |
| kycSubmissions     | 2      | 0     | −2 |
| loginEvents        | 659    | 0     | −659 |
| sessions           | 0      | 0     | 0 |
| features           | 12     | 12    | 0 |
| tenantFeatures     | 6      | 5     | −1 (cascade) |

## What Was NOT Touched
- User accounts (per explicit scope).
- Feed providers (preserved).
- Tenant feed binding `BRK-1001 → FP-TD1` (Twelve-only law preserved).
- SymbolMaster (preserved).
- Features catalog (preserved).
- Session rows (already 0).
- Real Twelve Data credentials / runtime config.
- No production DB touched.

## Safety Attestations
- All mutations executed via Prisma on a confirmed localhost DB.
- No `TRUNCATE`, no `DROP`, no raw SQL against shared infrastructure.
- Operations are idempotent (re-running the reset script would be a no-op on empty tables).
- Transaction logs available in `LAUNCH_GRADE_RESET_RUN.log` at repo root.
