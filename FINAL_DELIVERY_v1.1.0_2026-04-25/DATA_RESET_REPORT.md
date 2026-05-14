# DATA RESET REPORT — v1.1.0 (Increment E)

Date: 2026-04-28T08:39:54.877Z
Operator: Increment E orchestrator
Backup tool: pg_dump (pg_dump)

## Backup

- Path: `FINAL_DELIVERY_v1.1.0_2026-04-25/pre-reset-backup.sql`
- Format: pg_dump custom (-F c)
- Size: 104,007 bytes
- SHA-256: `41234619b497c582e19bdbb3d34846a0d3e6f23b4c615d600175d6f41bde8a40`

## Pre-state — row counts

| Table | Count |
|---|---|
| Tenant | 1 |
| User | 8 |
| Trade | 0 |
| Deposit | 0 |
| Withdrawal | 0 |
| InternalTransfer | 0 |
| Transaction | 0 |
| KycSubmission | 0 |
| Account | 3 |
| Client | 8 |
| AuditEntry | 0 |
| Session | 0 |
| LoginEvent | 22 |
| TenantLPBinding | 1 |
| TenantFeedBinding | 1 |
| LiquidityProvider | 7 |
| FeedProvider | 6 |

### Pre-state — users by realm

| Realm | Count |
|---|---|
| INFRAOS | 3 |
| BROKER | 2 |
| CLIENT | 3 |

### Pre-state — tenants

| ID | Name | Created |
|---|---|---|
| `BRK-1001` | Halcyon Markets | 2026-04-15T21:50:09.658Z |

### Pre-state — master registries

Liquidity Providers:

- `INTERNAL_BBOOK` — Broker (B-book)
- `LP-01` — FXMarketNet Prime
- `LP-02` — PrimeFX Liquidity
- `LP-03` — CoreDepth Aggregator
- `LP-04` — TrueEight Execution
- `LP-05` — Harbor REST Gateway
- `LP-09` — twelve feed provider

Feed Providers:

- `FP-001` — providerKey=`internal-simulated` state=UNKNOWN
- `FP-002` — providerKey=`internal-simulated` state=UNKNOWN
- `FP-003` — providerKey=`internal-simulated` state=UNKNOWN
- `FP-004` — providerKey=`internal-simulated` state=UNKNOWN
- `FP-005` — providerKey=`internal-simulated` state=UNKNOWN
- `FP-TD1` — providerKey=`twelve-data` state=RUNNING

## Wipe scope (single transaction)

DELETED: Trade, Account, Client, Deposit, Withdrawal, InternalTransfer,
Transaction, KycSubmission; LoginEvent older than 7 days;
User where realm IN (CLIENT,BROKER) AND tenantId IS NOT NULL;
TenantLPBinding/TenantFeedBinding/Tenant where id != 'ZRT-2001'.

PRESERVED: User where realm=INFRAOS; LiquidityProvider; FeedProvider;
SystemConfig (4 v1.1.0 switches stay default OFF); AuditEntry; recent LoginEvent.

## Zerith provisioning

- Tenant: `ZRT-2001` — Zerith Markets — region=EMEA, executionMode=B-book, traderAgreementVersion=1, lifecycle=LIVE
- Feed binding: providerKey=twelve-data, environment=PROD, isDefault=true (id=`cmoidl22s0002ddd5bzpmyoy5`)
- LP binding: lpId=INTERNAL_BBOOK, executionMode=B-book (id=`cmoidl22w0004ddd5nqx4634s`)

Users created (passwords delivered ONCE via gitignored CREDENTIALS_HANDOVER.local.md):

| User ID | Email | Realm | Schema Role | Intended Role |
|---|---|---|---|---|
| `cmoidl23b0006ddd58dbazad9` | `admin@zerithmarkets.com` | BROKER | BROKER_ADMIN | BROKER_ADMIN |
| `cmoidl23e0008ddd5i5jlhgcj` | `ops@zerithmarkets.com` | BROKER | BROKER_MANAGER | BROKER_MANAGER |
| `cmoidl23h000addd5yqxcua4b` | `compliance@zerithmarkets.com` | BROKER | BROKER_RISK | COMPLIANCE (mapped to BROKER_RISK; schema has no COMPLIANCE role) |
| `cmoidl23j000cddd5shrfbsfl` | `uat-trader@zerithmarkets.com` | CLIENT | TRADER | TRADER |

## Post-state — row counts

| Table | Count |
|---|---|
| Tenant | 1 |
| User | 7 |
| Trade | 0 |
| Deposit | 0 |
| Withdrawal | 0 |
| InternalTransfer | 0 |
| Transaction | 0 |
| KycSubmission | 0 |
| Account | 0 |
| Client | 0 |
| AuditEntry | 0 |
| Session | 0 |
| LoginEvent | 22 |
| TenantLPBinding | 1 |
| TenantFeedBinding | 1 |
| LiquidityProvider | 7 |
| FeedProvider | 6 |

### Post-state — users by realm

| Realm | Count |
|---|---|
| INFRAOS | 3 |
| BROKER | 3 |
| CLIENT | 1 |

### Post-state — tenants

| ID | Name | Created |
|---|---|---|
| `ZRT-2001` | Zerith Markets | 2026-04-28T08:39:54.809Z |

## Validation invariants

- [✓] Exactly 1 tenant remaining (1)
- [✓] Trade rows = 0 (0)
- [✓] Account rows = 0 (0)
- [✓] Client rows = 0 (0)
- [✓] Deposit rows = 0 (0)
- [✓] Withdrawal rows = 0 (0)
- [✓] InternalTransfer rows = 0 (0)
- [✓] Transaction rows = 0 (0)
- [✓] KycSubmission rows = 0 (0)
- [✓] User total = 7 (3 InfraOS preserved + 4 Zerith) — got 7
- [✓] LP master registry preserved (7 → 7)
- [✓] Feed master registry preserved (6 → 6)
- [✓] AuditEntry preserved (0 → 0)

Backup verified before any DELETE ran. Transaction was atomic.

## Post-validation outcomes

| Check | Result |
|---|---|
| pm2 services online (api/broker/client/infraos) | ✓ all 4 online (ports 4100/4101/4102/4103) |
| Vitest suite | ✓ 98/98 passed across 7 files |
| Playwright e2e | ✓ 23/23 passed (broker, client, infraos, api projects) |
| DB invariant: tenants=1 | ✓ |
| DB invariant: users=7 (3 INFRAOS + 3 BROKER + 1 CLIENT) | ✓ |
| DB invariant: Zerith Markets present | ✓ |
| DB invariant: 1 feed binding (twelve-data, isDefault) | ✓ |
| DB invariant: 1 LP binding (INTERNAL_BBOOK, B-book) | ✓ |
| HTTP /api/risk/bbook-exposure wiring | ✓ returns 401 unauthenticated (route mounted, auth-gated) |

A pre-flight TypeScript regression in `mt5-connector.ts` (`observedAt`
expected `Date | string`, was passing `number`) was discovered and fixed
during the production rebuild step. Fix: `new Date(bars[bars.length - 1]?.t ?? Date.now())`.

## Deviations from spec (and why)

| Spec field | Reality | Resolution |
|---|---|---|
| `Tenant.slug` | column does not exist | omitted silently |
| `Tenant.activeFeedProvider` | column does not exist | encoded via `TenantFeedBinding.isDefault=true` |
| Role `COMPLIANCE` | enum has no `COMPLIANCE` value | `compliance@zerithmarkets.com` provisioned as `BROKER_RISK` (closest semantic) |
| `TenantFeedBinding.providerKey` | binding uses `providerId` (FK) | resolved by lookup `FeedProvider.findFirst({ providerKey: 'twelve-data' })` |
| `TenantFeedBinding.enabled` / `TenantLPBinding.enabled` | no such column | binding existence = enabled; `isDefault=true` set on feed binding |

Backup file (`pre-reset-backup.sql`) is on disk in this folder but is
gitignored — it is a local-only restore artefact and must not be committed.
