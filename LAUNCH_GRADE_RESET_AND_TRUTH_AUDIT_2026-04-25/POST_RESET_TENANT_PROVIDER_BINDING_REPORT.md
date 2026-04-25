# Post-Reset Tenant / Provider / Binding Report
**Probed:** 2026-04-24T21:59Z (live DB via Prisma)
**Source:** `aeronex-api/scripts/launch-grade-feed-state.ts` + discovery script. Raw at [POST_RESET_FEED_STATE.log](POST_RESET_FEED_STATE.log) and [POST_RESET_DISCOVERY.log](POST_RESET_DISCOVERY.log).

## Tenants (live)

| Tenant ID | Name             | Env  | Lifecycle | Status | Notes |
|-----------|------------------|------|-----------|--------|-------|
| BRK-1001  | Halcyon Markets  | PROD | LIVE      | active | **Sole launch tenant** |

✅ Confirms only BRK-1001 is the active launch tenant.

## Tenant Feed Bindings (live)

| Binding ID                          | Tenant   | Provider | Provider name | Environment | Default | Override policy   |
|-------------------------------------|----------|----------|---------------|-------------|---------|-------------------|
| `cmob6orqq0001sixkhyylygke`         | BRK-1001 | FP-TD1   | Twelve Data   | PROD        | true    | tenant-default    |

✅ Confirms only Twelve Data (FP-TD1) is bound — Twelve-only law preserved.

## Feed Provider Registry (live)

| ID     | Name                | providerKey         | Enabled | Mode    | State    | latencyMs | uptimePct | symbols | qualityScore |
|--------|---------------------|---------------------|:-------:|---------|----------|----------:|----------:|--------:|-------------:|
| FP-TD1 | Twelve Data         | twelve-data         | ✅      | PRIMARY | RUNNING  | 0         | 0         | 0       | 0            |
| FP-001 | OneZero Feed Core   | internal-simulated  | ✅      | STANDBY | UNKNOWN  | 0         | 0         | 0       | 0            |
| FP-002 | PrimeXM Stream      | internal-simulated  | ✅      | STANDBY | UNKNOWN  | 0         | 0         | 0       | 0            |
| FP-003 | Integral OCX Backup | internal-simulated  | ✅      | STANDBY | UNKNOWN  | 0         | 0         | 0       | 0            |
| FP-004 | Cboe FX Cold        | internal-simulated  | ✅      | STANDBY | UNKNOWN  | 0         | 0         | 0       | 0            |
| FP-005 | Barchart Reference  | internal-simulated  | ✅      | STANDBY | UNKNOWN  | 0         | 0         | 0       | 0            |

✅ No fake telemetry remains. FP-TD1 `state=RUNNING` is honest — backed by `/api/health` reporting `twelveBinding: ok` and the runtimeConfig (`probeSymbol: EURUSD`, env-bound credential `TWELVE_DATA_API_KEY`). Its numeric metrics are honest zeros because no telemetry sampler has populated them yet.

## Liquidity Providers (live)

| Count | Bound to BRK-1001 | Orphan rows |
|------:|------------------:|------------:|
| 6     | 1                 | 0           |

LPs retained: LP-01 (FXMarketNet Prime) — bound; LP-02..LP-05, LP-09 — registry-only. Test/audit orphans removed.

## Tenant LP Bindings (live)
| Tenant   | LP    | Notes |
|----------|-------|-------|
| BRK-1001 | LP-01 | Sole launch LP binding |

## Symbols & Features (live)
- `symbolMaster`: 17 ACTIVE rows (preserved).
- `features`: 12 catalog rows; `tenantFeatures`: 5 entitlements on BRK-1001.

## Alignment Statements
- ✅ Only **BRK-1001** is the active launch tenant.
- ✅ Only **FP-TD1 / Twelve Data** is the active launch feed binding.
- ✅ Only **LP-01** is the active launch LP binding.
- ✅ All `internal-simulated` providers are honest zero-state (UNKNOWN / STANDBY / 0 metrics) — no synthetic uptime or symbol counts.
