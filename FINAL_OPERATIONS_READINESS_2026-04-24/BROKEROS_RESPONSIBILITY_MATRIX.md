# BROKER OS RESPONSIBILITY MATRIX
Tenant-scoped control ownership.

## Scope rule
Broker OS acts only within its own tenant. All mutations carry `x-tenant-id`; the API's RBAC layer rejects any broker-realm role attempting to address another tenant. This is enforced in `aeronex-api/src/lib/rbac.ts` and the terminal's `middleware.ts`.

## 1. Symbol management (tenant-scoped)

| Capability | Allowed | UI | API | Status |
|---|---|---|---|---|
| Enable/disable symbol for this tenant | Yes | `/risk/symbols` in broker terminal | `PATCH /api/symbols/:code` (tenant-scoped) | Present |
| Set symbol display order / category visibility | Yes | `/risk/symbols` | `PATCH /api/symbols/:code` | Present |
| Symbol alias (approved mapping only) | Yes, within InfraOS-approved alias rules | `/risk/symbols` | `PATCH /api/symbols/:code` alias field | Present |
| Global symbol CRUD (master symbol list) | **No** — InfraOS only | — | — | Correctly locked out |
| Session visibility / spread profile | Read-only from broker | `/risk/symbols` | `GET /api/symbols` | Present |

## 2. Feed integration (tenant-scoped)

| Capability | Allowed | UI | API | Status |
|---|---|---|---|---|
| View current tenant feed binding | Yes | `/risk/feed-status` (if present) or `/governance` | `GET /api/tenants/:id/feed-bindings` | Present |
| Select from **InfraOS-approved** providers only | Yes | — | `POST /api/tenants/:id/feed-bindings` (rejects non-approved providers) | Present |
| Connection test / retest | Partial | — | `POST /api/feed-providers/:id/connection-test` | Present API; no dedicated broker-side button |
| View quote freshness / symbol sync for this tenant | Yes | `/risk` dashboards | `GET /api/feed-providers`, `GET /api/symbols?health=1` | Present |
| Edit global provider registry | **No** | — | `PATCH /api/feed-providers/:id` gated `PROVIDER_ADMIN` | Correctly locked out |
| Raw provider secrets / credentialRef | **No** | — | `GET /api/feed-providers` redacts secret fields | Correctly locked out |
| Create new provider | **No** | — | `POST /api/feed-providers` gated `PROVIDER_ADMIN` | Correctly locked out |
| Bypass Twelve-only policy in prod | **No** | — | Runtime hard-lock via `isProviderAllowedInProd` | Impossible by design |
| Activate unsafe fallback | **No** | — | `getInternalSimulatedFallback` throws `simulated-fallback-blocked` | Impossible by design |

## 3. User and operational controls (tenant users only)

| Capability | Allowed | UI | API | Status |
|---|---|---|---|---|
| Activate / deactivate tenant user | Yes | `/governance/users`, `/governance/compliance` | `PATCH /api/clients/:id status=ACTIVE|FROZEN|ARCHIVED` | Present, audited |
| Account freeze / unfreeze | Yes | `/governance/compliance` | `PATCH /api/clients/:id` | Present, audited |
| Password reset trigger (generates reset token / email) | Yes | `/governance/users` | `POST /api/clients/:id/reset-password` | Present, audited |
| MFA reset trigger (wipe `twoFactorSecret`, force re-enroll) | **Gap** — not exposed to broker support | — | — | Missing endpoint |
| View user lock status / last login / anomalies | Yes | `/governance/users` | `GET /api/clients`, `GET /api/users` (scoped) | Present |
| Support note / operational tag on a user | Yes | `/governance/compliance` | `PATCH /api/clients/:id notes` | Present |
| Revoke a user's sessions (admin-initiated) | **Gap** — only user can self-revoke | — | — | Missing endpoint |
| Create broker-terminal staff user | Yes | `/governance/users` | `POST /api/users` role in broker-realm set | Present |

## 4. Trade and risk operations

| Capability | Allowed | UI | API | Status |
|---|---|---|---|---|
| Read full trade state for tenant | Yes | `/risk/trades`, `/governance` | `GET /api/trades?tenantId=…` | Present |
| Close-only mode for the tenant | Yes (with approval) | — | `POST /api/actions` with tenant target | Present via generic action endpoint |
| Per-symbol tradability toggle | Yes | `/risk/symbols` | `PATCH /api/symbols/:code` | Present |
| Tag support-level issue | Yes | `/risk` or `/governance` | Support-action API | Present |
| Quote staleness warning visibility | Yes | Dashboard banners | `GET /api/feed-providers` | Present |
| Rejected order diagnostics | Yes (read-only) | `/risk/trades` | `GET /api/trades?status=REJECTED` | Present |
| Force-flatten all positions tenant-wide | **Gap / not allowed** — requires InfraOS escalation | — | — | Correctly restricted |

## 5. What Broker OS must never do

All of the below are guarded at the API layer by role checks and/or runtime hard-locks. Verified this pass by inspection:

- Mutate another tenant's data (blocked by `x-tenant-id` scoping + RBAC realm check).
- Create or edit the master provider registry.
- Read or write `credentialRef` / `credentialSecret` fields.
- Activate `internal-simulated` or any non-Twelve provider in production.
- Run `/api/admin/cleanup` (requires `INFRAOS_WRITE`).
- Trigger platform-wide maintenance.
- Disable audit logging.
- Bypass env-guard or strict-prod classifier (these are boot-time, not API-time, so no client can even reach this path).

## 6. Audit expectation
Every broker-scope mutation above that has `Present, audited` in the status column writes an `AuditLog` row carrying actor, tenantId, action, target, and timestamp, consumable at `GET /api/audit` (broker realm sees own tenant only; InfraOS sees all).

## 7. Gaps slated for remediation (named in the final decision)

| # | Gap | Proposed endpoint |
|---|---|---|
| B1 | Admin MFA reset | `POST /api/clients/:id/mfa-reset` — wipes `twoFactorSecret`, sets `mustReenrollTotp=true`, audit `CRIT` |
| B2 | Admin session revocation | `POST /api/clients/:id/sessions/revoke` — clears session rows, audit `CRIT` |
| B3 | Tenant binding retest shortcut | `POST /api/tenants/:id/feed-bindings/:providerId/retest` — re-exercise connection-test without re-creating binding |
