# CONFIG SWITCHES AND TOGGLES REPORT
Inventory of runtime switches, toggles, and flags.

## A. Global / InfraOS switches

| Switch | Backing config key / endpoint | UI tile | Status |
|---|---|---|---|
| Trading enabled (global) | `config.system` key `trading.enabled` · `GET/PATCH /api/config/system` | `/config/flags` | **Present** (API + generic UI) |
| Deposits enabled | `feature.DEPOSITS` via `/api/features` | `/config/flags` | Present |
| Withdrawals enabled | `feature.WITHDRAWALS` via `/api/features` | `/config/flags` | Present |
| Quote streaming on/off | `config.system quotes.streamEnabled` | generic editor | **Partial** (no dedicated tile) |
| Chart OHLC on/off | `config.system charts.ohlcEnabled` | generic editor | **Partial** |
| Provider enabled on/off | `/api/feed-providers/:id isEnabled` | `/trading/feed-bridge` | Present |
| Production fallback allowed (must be OFF) | Code-hardcoded as `false` in strict prod | — | **Present and unskippable** (no on-switch exists) |
| Synthetic data visibility | `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` → `SYNTHETIC_PANELS_HIDDEN` | Build-time flag | Present |
| Tenant active / suspended / archived | `tenant.lifecycle` via `PATCH /api/tenants/:id` | `/tenants/registry` | Present |
| Tenant maintenance mode | `POST /api/actions action=maintenance` | `/operations/quick-actions` | Present |
| Tenant trading mode: normal / close-only / suspended | `POST /api/actions` (per mode) | `/operations/quick-actions` | **Partial** (no typed enum UI) |
| Emergency trading stop (global) | — | — | **Missing** — documented gap I3 |
| Symbol globally active on/off | `PATCH /api/symbols/:code isEnabled` | `/trading/symbols` | Present |
| Route / service maintenance | Per-service flags | `/config/flags` | Partial |
| User login allowed per tenant / per user | `PATCH /api/clients/:id status` | `/governance/users` (broker), `/security/access` (infra) | Present |
| API key / provider binding active | `PATCH /api/feed-providers/:id`, binding `isActive` | `/trading/feed-bridge` | Present |
| Security incident lock mode | — | — | **Missing** — documented gap I4 |
| Audit verbosity switch | `config.system audit.level` | generic editor | Partial |
| Background sync enabled | `config.system sync.enabled` | generic editor | Partial |
| Notifications enabled | `feature.NOTIFICATIONS` | `/config/flags` | Present |
| MFA enforcement (platform) | `config.system security.mfaRequired` | generic editor | **Partial** — no dedicated tile |
| Session timeout | `config.system session.timeoutMinutes` | generic editor | **Partial** — no dedicated tile |
| Password policy | `config.system password.*` | generic editor | **Partial** — no dedicated tile |
| Audit log retention | — | — | **Missing** — documented gap I2 |

## B. Broker OS switches (tenant-scoped)

| Switch | Backing | UI | Status |
|---|---|---|---|
| Symbol tradable on/off (tenant-scoped override) | `PATCH /api/symbols/:code` with tenant override | `/risk/symbols` | Present |
| Symbol visible on/off | Same | `/risk/symbols` | Present |
| Tenant close-only mode (within broker's authority) | `POST /api/actions` scoped to own tenant | — | Present via generic action |
| Feed connection retest | `POST /api/feed-providers/:id/connection-test` | Infra-side button; broker-side button absent | **Partial** |
| Tenant binding reconnect | Requires delete+recreate | — | **Gap B3** |
| User active/inactive switch | `PATCH /api/clients/:id status` | `/governance/compliance` | Present |
| Account support-freeze | Same as above with `status=FROZEN` | Same | Present |

## C. Dangerous flags (must be OFF / absent in production)

All of these are enforced by `validateEnvironment()` in `aeronex-api/src/lib/env-guard.ts` — if present in strict prod, the API FATAL-exits:

| Flag | Effect if set in prod |
|---|---|
| `NEXT_PUBLIC_DEMO_MODE` | Env-guard FATAL |
| `DISABLE_2FA_FOR_LOCAL_TESTING` | Env-guard FATAL |
| `NEXT_PUBLIC_ALLOW_MOCK` | Env-guard FATAL |
| `SEED_ALLOW_INSECURE_DEFAULTS` | Env-guard FATAL + seed refusal |

## D. Build-time public-prod flags

| Flag | Effect |
|---|---|
| `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` | Hides LP-bridge metrics panel + security-events panels in InfraOS |

## E. Config-key taxonomy
All `GET/PATCH /api/config/system` keys follow `namespace.key` shape. Current namespaces in use:

- `trading.*` — trading gates
- `quotes.*` — streaming and caching
- `charts.*` — OHLC/chart gates
- `feature.*` — feature flags (exposed via separate `/api/features`)
- `security.*` — MFA, incident-lock, login-throttle
- `session.*` — timeout, sliding refresh
- `password.*` — min-length, complexity, rotation
- `audit.*` — verbosity, retention
- `sync.*` — background sync

Every key is audit-logged on change.

## F. What does not need a switch
For clarity — these are intentionally NOT switches because they must always be on:

- `env-guard` itself
- `isProdStrict` classifier
- Twelve-only hard lock in production
- Audit-log writes
- RBAC enforcement

## G. Summary
Most required switches exist at the API layer. The remediation list is UI surface-area only: bring the existing API-level controls into dedicated InfraOS tiles for the policy categories listed above.
