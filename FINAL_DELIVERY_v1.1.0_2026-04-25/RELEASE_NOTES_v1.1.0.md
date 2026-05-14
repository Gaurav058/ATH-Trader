# RELEASE NOTES — v1.1.0 (Zerith Markets B-book Edition)

Tag: `v1.1.0`
Date: 2026-04-25
Baseline: `v1.0.0-gtm` (commit `c33b1ac`)

## Highlights

v1.1.0 adds first-class B-book execution for ATH-Trader: a configurable
internal B-book liquidity counterparty, broker-facing exposure analytics,
infrastructure-side master switches, an MT5 market-data adapter scaffold,
and an audited destructive data-reset + tenant-provisioning flow that
brings up Zerith Markets as the first live customer tenant.

## What's new

### Backend / schema

- New LP master row `INTERNAL_BBOOK` (LiquidityProvider).
- `Tenant.executionMode` (`"A-book" | "B-book"`, default `"A-book"`).
- `TenantLPBinding.executionMode` (string, nullable).
- 4 new `SystemConfig` master switches (all default OFF):
  - `mt5_connector_enabled`
  - `mt5_connector_prod_eligible` (the Twelve-only PROD law gate)
  - `bbook_execution_enabled`
  - `data_reset_enabled`
- Typed accessor `getSystemConfigBool(key, defaultValue)`.
- `isProviderAllowedInProd` refactored to async; covers the new MT5 prod-eligibility gate.
- New MT5 connector adapter at `aeronex-api/src/lib/market-data/providers/mt5-connector.ts`.

### B-book exposure surface (BrokerOS)

- New page: `aeronex-broker-terminal/src/app/risk/bbook-exposure/page.tsx`.
- New API: `GET /api/risk/bbook-exposure` (auth-gated, returns aggregated open-trade exposure when bbook switch is ON, tenant or LP-binding is in B-book mode, and `INTERNAL_BBOOK` is bound).
- Risk aggregation helpers in `aeronex-api/src/lib/risk/bbook.ts`.

### InfraOS surfaces

- 4 new switch rows on `/operations/quick-actions`.
- MT5 Connector status card on `/trading/feed-bridge`.
- `INTERNAL_BBOOK` row on `/trading/lp`.
- `Execution Mode` column on BrokerOS `/risk/lp-bridge`.

### Destructive reset + tenant handover

- Pre-reset `pg_dump` custom-format backup (sha256 captured).
- Single transaction wipes test data while preserving INFRAOS users, master registries (LP, FeedProvider), `SystemConfig`, `AuditEntry`, and recent `LoginEvent` (≤7 days).
- Provisions tenant `ZRT-2001` "Zerith Markets" (region=EMEA, executionMode=B-book, lifecycle=LIVE) with feed binding to `twelve-data` (isDefault) and LP binding to `INTERNAL_BBOOK`.
- 4 Zerith users (admin/ops/compliance/uat-trader) with 24-char crypto-random argon2id passwords and `mustChangePassword=true`.
- Plaintext credentials delivered ONCE via gitignored `CREDENTIALS_HANDOVER.local.md`.

## Test count

| Suite | v1.0.0-gtm | v1.1.0 |
|---|---|---|
| Vitest (aeronex-api) | 70 | 98 |
| Playwright e2e | (deferred at gtm) | 23 |

Net: +28 vitest cases (+12 mt5-connector, +8 risk-engine extensions, +8 bbook-exposure).

## Deviations from spec (recorded in `DATA_RESET_REPORT.md`)

- `Tenant.slug` and `Tenant.activeFeedProvider` columns absent → omitted; active feed expressed via `TenantFeedBinding.isDefault=true`.
- `Role.COMPLIANCE` enum value absent → `compliance@zerithmarkets.com` provisioned as `BROKER_RISK` (closest semantic).
- `TenantFeedBinding.providerKey` / `*.enabled` columns absent → resolved by FK lookup; binding existence = enabled.

## Bug fixes

- `aeronex-api/src/lib/market-data/providers/mt5-connector.ts`: pass `Date` (not `number`) to `normalizeOHLCSeries.observedAt` to satisfy the `Date | string` contract.

## Commits since `v1.0.0-gtm`

```
155bd0c v1.1.0/F: UI/UX standards pass on flagship pages
3b98df7 v1.1.0/E: destructive data reset + Zerith Markets provisioning
e48ae6e feat(v1.1.0): /risk/bbook-exposure page + API + 8 tests
87c5c2b feat(v1.1.0): UI surfaces for v1.1.0 switches, MT5 status, B-book column
d62ae11 feat(v1.1.0): MT5 connector adapter + bbook/data-reset switch scaffold
```

## Operational state at tag

- pm2 services: 4/4 online (api 4103, broker 4100, client 4101, infraos 4102)
- DB: 1 tenant (`ZRT-2001`), 7 users (3 INFRAOS + 3 BROKER + 1 CLIENT)
- SystemConfig: all 4 v1.1.0 switches default OFF (Twelve-only PROD law intact via `mt5_connector_prod_eligible=false`)
- Backup: `FINAL_DELIVERY_v1.1.0_2026-04-25/pre-reset-backup.sql` (104 KB, sha256 in `DATA_RESET_REPORT.md`)
