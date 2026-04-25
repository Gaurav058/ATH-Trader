# 1. InfraOS — Tenant & Master Control Report

**Date:** 2026-04-25
**Stack:** localhost ATH Trader (aeronex-api / aeronex-infraos / aeronex-broker / aeronex-client)
**Mode:** Pre-Lock Operations Implementation

> Truthful audit. Every claim below maps to an actual file path. No fictional surfaces.

---

## A1. Tenant Management — Surface Map

| Capability                          | API                                                   | UI                                                                 | State |
|-------------------------------------|-------------------------------------------------------|--------------------------------------------------------------------|-------|
| List tenants                        | `GET /api/tenants`                                    | [tenants/registry/page.tsx](aeronex-infraos/src/app/tenants/registry/page.tsx) | ✅ wired |
| Tenant detail                       | `GET /api/tenants/[id]`                               | [tenants/[id]/page.tsx](aeronex-infraos/src/app/tenants/%5Bid%5D/page.tsx) | ✅ wired |
| Add tenant                          | `POST /api/tenants`                                   | tenant registry → "New Tenant" modal                                | ✅ wired |
| Edit tenant (lifecycle / payment / compliance / security / whiteLabel) | `PATCH /api/tenants/[id]` | tenant detail page                                                  | ✅ wired |
| Suspend tenant                      | `POST /api/actions { action: "disable-tenant" }`      | [operations/quick-actions/page.tsx](aeronex-infraos/src/app/operations/quick-actions/page.tsx) | ✅ wired (audited CRIT) |
| Reactivate tenant                   | `POST /api/actions { action: "enable-tenant" }`       | quick-actions                                                       | ✅ wired |
| Maintenance mode (RESTRICTED)       | `POST /api/actions { action: "maintenance" }`         | quick-actions                                                       | ✅ wired |
| Restore from RESTRICTED             | `POST /api/actions { action: "restore" }`             | quick-actions                                                       | ✅ wired |
| Module on/off                       | `POST /api/actions { action: "module-toggle" }`       | quick-actions                                                       | ✅ wired |
| Tenant features (granular flags)    | `GET/PATCH /api/tenants/[id]/features`                | [config/flags/page.tsx](aeronex-infraos/src/app/config/flags/page.tsx) | ✅ wired |
| Stop trading (fleet READ_ONLY)      | `POST /api/actions { action: "stop-trading" }`        | quick-actions                                                       | ✅ **NEW** (added pre-lock) |
| Resume trading                      | `POST /api/actions { action: "resume-trading" }`      | quick-actions                                                       | ✅ **NEW** |
| Freeze all clients                  | `POST /api/actions { action: "freeze-all-clients" }`  | quick-actions                                                       | ✅ **NEW** |
| Freeze all accounts                 | `POST /api/actions { action: "freeze-all-accounts" }` | quick-actions                                                       | ✅ **NEW** |
| Thaw all accounts                   | `POST /api/actions { action: "thaw-all-accounts" }`   | quick-actions                                                       | ✅ **NEW** |
| Emergency freeze (tenant + clients + accounts + incident) | `POST /api/actions { action: "emergency-freeze" }` | quick-actions                                                       | ✅ **NEW** (audited CRIT, opens SEV1 incident) |
| Bulk client status change           | `POST /api/clients/bulk-status`                       | broker clients page (also callable by InfraOS via bearer)           | ✅ wired |
| Activate backup feed                | `POST /api/actions { action: "activate-backup" }`     | quick-actions                                                       | ✅ wired (audited CRIT) |
| Suspend / resume billing            | `POST /api/actions { action: "suspend-billing" }` etc.| quick-actions + [operations/billing](aeronex-infraos/src/app/operations/billing/page.tsx) | ✅ wired |
| Invoice retry                       | `POST /api/actions { action: "invoice-retry" }`       | quick-actions                                                       | ✅ wired |
| Rotate support engineer             | `POST /api/actions { action: "rotate-support" }`      | quick-actions                                                       | ✅ wired |
| Refresh branding cache              | `POST /api/actions { action: "refresh-brand" }`       | quick-actions                                                       | ✅ wired |
| Revalidate domain                   | `POST /api/actions { action: "revalidate-domain" }`   | quick-actions                                                       | ✅ wired |
| Acknowledge open incident           | `POST /api/actions { action: "ack-incident" }`        | quick-actions / alerts                                              | ✅ wired |

## Tenant Detail Page Coverage

The tenant detail page surfaces every Tenant model field:

- `id`, `name`, `legalEntity`, `region`, `primaryDomain`, `environment`
- `lifecycle` (DRAFT/LIVE/RESTRICTED/SUSPENDED/ARCHIVED), `payment`, `compliance`, `security`, `whiteLabel`
- `modulesActive`, `feed` state
- `ownerUserId`, `supportEngineer`, `lastUpdatedBy`, `lastActivity`
- `marginCallLevel`, `stopOutLevel`, `autoLiquidate`, `autoFreezeOnBreach`

## A2. Safe Remove Model

The portal does **not** expose hard `DELETE /api/tenants/[id]` as a normal action. The default destructive path is:

1. `disable-tenant` (lifecycle → `SUSPENDED`) — audited CRIT.
2. `freeze-all-accounts` — fleet-wide trading halt.
3. `freeze-all-clients` — login lockout.
4. `suspend-billing` — block invoicing.
5. Tenant remains in DB for audit and compliance retention.

Hard deletion is intentionally not surfaced; the tenant lifecycle enum supports `ARCHIVED` for end-of-life.

## A3 / A4. Bridge / Feed / LP — see report 2

Covered in [INFRAOS_BRIDGE_WHITE_LABEL_SWITCHES_REPORT.md](INFRAOS_BRIDGE_WHITE_LABEL_SWITCHES_REPORT.md).

## A6. Smart Switch Inventory (live)

| Action key                | Severity | Mutates                                  | Reuses existing field |
|---------------------------|----------|-------------------------------------------|------------------------|
| enable-tenant             | INFO     | Tenant.lifecycle = LIVE                   | yes |
| disable-tenant            | CRIT     | Tenant.lifecycle = SUSPENDED              | yes |
| maintenance               | INFO     | Tenant.lifecycle = RESTRICTED             | yes |
| restore                   | INFO     | Tenant.lifecycle = LIVE, payment = PAID   | yes |
| module-toggle             | INFO     | Tenant.modulesActive 0 ↔ 12               | yes |
| invoice-retry             | INFO     | Invoice.payment OVERDUE → DUE_SOON        | yes |
| suspend-billing           | CRIT     | Tenant.payment = SUSPENDED_BILLING        | yes |
| activate-backup           | CRIT     | Tenant.feed = FAILOVER_ACTIVE             | yes |
| rotate-support            | INFO     | Tenant.supportEngineer rotated            | yes |
| stop-trading              | CRIT     | Account.status → READ_ONLY (fleet)        | yes (NEW) |
| resume-trading            | INFO     | Account.status READ_ONLY → ACTIVE         | yes (NEW) |
| freeze-all-clients        | CRIT     | Client.status → FROZEN (fleet)            | yes (NEW) |
| freeze-all-accounts       | CRIT     | Account.status → FROZEN (fleet)           | yes (NEW) |
| thaw-all-accounts         | INFO     | Account.status FROZEN → ACTIVE            | yes (NEW) |
| emergency-freeze          | CRIT     | Tenant SUSPENDED + clients FROZEN + accounts FROZEN + opens SEV1 incident | yes (NEW) |
| ack-incident              | INFO     | Incident.status → MITIGATED               | yes |
| payment-reminder          | INFO     | (notification only)                       | n/a |
| onboarding-email          | INFO     | (notification only)                       | n/a |
| resync                    | INFO     | (background job stub)                     | n/a |
| refresh-brand             | INFO     | (cache clear)                             | n/a |
| revalidate-domain         | INFO     | (DNS check)                               | n/a |

Total: 21 smart actions. All run through one endpoint with realm guard `INFRAOS` + role `INFRAOS_WRITE` and write a single audit row each.

## A7. InfraOS Operational Panels — coverage

| Panel             | Page                                                                    | Coverage |
|-------------------|-------------------------------------------------------------------------|----------|
| Tenant Registry   | [tenants/registry](aeronex-infraos/src/app/tenants/registry/page.tsx)   | ✅ |
| Tenant Details    | [tenants/[id]](aeronex-infraos/src/app/tenants/%5Bid%5D/page.tsx)       | ✅ |
| Quick Actions     | [operations/quick-actions](aeronex-infraos/src/app/operations/quick-actions/page.tsx) | ✅ — wires every action above |
| Bridge & Feed     | [trading/feed-bridge](aeronex-infraos/src/app/trading/feed-bridge/page.tsx) | ✅ |
| LP / Liquidity    | [trading/lp](aeronex-infraos/src/app/trading/lp/page.tsx)               | ✅ |
| White Label       | [config/templates/branding](aeronex-infraos/src/app/config/templates/branding/page.tsx) | ✅ |
| Security & Access | [security/*](aeronex-infraos/src/app/security)                          | ✅ |
| Billing / Plan    | [operations/billing](aeronex-infraos/src/app/operations/billing/page.tsx) | ✅ |
| Activity / Audit  | [activity](aeronex-infraos/src/app/activity/page.tsx) + security/audit  | ✅ |
| Health / Diagnostics | [trading/health](aeronex-infraos/src/app/trading/health/page.tsx)    | ✅ |
| Alerts / Incidents | [alerts](aeronex-infraos/src/app/alerts/page.tsx)                      | ✅ |
| Config / Policy   | [config/*](aeronex-infraos/src/app/config) + dealing-policy             | ✅ |

## Validation

- `next build` for aeronex-api compiled successfully with the new actions registered.
- `pm2 ls`: all four apps online; aeronex-api healthy at port 4103 (`GET /api/health` → 200).
- Unauth probe on `POST /api/actions` → 403 (realm + role guard active).
- All new fleet actions (freeze-all-*, stop-trading, emergency-freeze) reuse existing schema fields — no migration needed, no DB-owner blocker.

## Verdict for InfraOS Tenant & Master Control

**OPERATIONAL.** Master plane covers tenant lifecycle, fleet-level safety actions, billing, branding, and audit. The single remaining infrastructure-level gap is dedicated `closeOnly` / `maintenanceMode` / `onboardingMode` boolean columns on Tenant — currently expressed via `lifecycle = RESTRICTED` (functionally equivalent) and account-level `READ_ONLY` (functionally equivalent for trading freeze). Those columns are listed under "deferred to DB-owner migration" in the final status report.
