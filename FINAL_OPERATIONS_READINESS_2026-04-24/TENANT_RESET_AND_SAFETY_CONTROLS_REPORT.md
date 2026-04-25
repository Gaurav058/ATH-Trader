# TENANT RESET AND SAFETY CONTROLS REPORT
Destructive-action surface governance.

## Principle
Destructive admin actions in a multi-tenant SaaS must never be one-click. The current platform enforces this via three mechanisms:

1. Multi-step confirmation in UI for irreversible actions.
2. Role gate (`PROVIDER_ADMIN` + `INFRAOS_WRITE` for the most dangerous).
3. Soft-archive preferred over hard delete wherever possible (`lifecycle=ARCHIVED` instead of row removal).

## Current reset / safety surfaces

| Action | Scope | Destructive? | Protection | Endpoint | Status |
|---|---|---|---|---|---|
| Soft archive tenant | Tenant | Reversible | Lifecycle flag + audit | `PATCH /api/tenants/:id lifecycle=ARCHIVED` | Present |
| Suspend tenant (freeze) | Tenant | Reversible | Lifecycle flag + audit | `POST /api/actions action=suspend-tenant` | Present |
| Maintenance mode (tenant) | Tenant | Reversible | Audit | `POST /api/actions action=maintenance` | Present |
| Test data cleanup (non-destructive for real tenants) | Infra | Destructive on test rows only | `INFRAOS_WRITE` role + reason field | `POST /api/admin/cleanup` | Present; audited `CRIT` |
| Symbol resync | Platform | Non-destructive | Audit | `POST /api/actions action=resync` | Present |
| Feed binding refresh (soft) | Tenant | Non-destructive | Audit | Re-POST binding row | Present |
| User password reset | User | Reversible (email token) | Audit | `POST /api/clients/:id/reset-password` | Present |
| Seeded user rotation (one-shot in prior pass) | Platform | Semi-destructive (wipes TOTP) | Script-only, audited externally | `scripts/seeded-user-cleanup.ts` | One-shot, already executed |
| Legacy PROD binding purge (one-shot in prior pass) | Platform | Destructive (row delete) | Script-only, audited externally | `scripts/remove-legacy-prod-bindings.ts` | One-shot, already executed |
| Tenant full data reset (hard delete) | Tenant | **Not supported from UI** | — | — | Intentionally absent |

## What is intentionally NOT available

The following are **deliberately** absent from the platform as a safety-by-design decision. Any requirement for them must go through a ticketed DBA pipeline with four-eyes sign-off:

- Hard-delete a tenant and all its data.
- Hard-delete a user row (only soft-archive is available).
- Drop / truncate any domain table.
- Rotate RSA / JWT signing keys at runtime (restart with new secret required).
- Disable audit logging.

This is the correct posture for a broker-operated SaaS. Recoverability and regulatory retention beat operational convenience.

## Protection rubric (what we verified)

Requirement from prompt §6 → current status:

| # | Rule | Status |
|---|---|---|
| 1 | Full data reset must be heavily protected | Not supported at all from UI — stronger than "heavily protected" |
| 2 | Require multi-step confirmation | `/operations/quick-actions` uses confirm modals + reason field |
| 3 | Require explicit tenant selection | Every destructive call carries `tenantId` + UI forces selection |
| 4 | Require reason entry | `reason` field required on `/api/actions` and `/api/admin/cleanup` |
| 5 | Require audit trail | All such endpoints write `AuditLog` with `severity=CRIT` |
| 6 | Prefer soft reset / archive / deactivate | `ARCHIVED` lifecycle + `FROZEN` status + feature-flag disable cover all routine needs |
| 7 | No unsafe reset from Broker OS if InfraOS-only | Broker RBAC rejects writes to `/api/tenants` / `/api/admin/*` |
| 8 | If destructive reset is unsupported, state clearly | This report states it clearly above |

## Non-destructive alternatives provided

For the most common operator pain-points:

| Need | Safe alternative |
|---|---|
| "Reset a tenant for re-onboarding" | Soft-archive → create fresh tenant → migrate users via InfraOS |
| "User lost 2FA" | Gap B1 (MFA reset endpoint) — interim: DBA script |
| "Tenant has stale symbols" | Symbol resync action (audited) |
| "Tenant feed binding is wrong" | Update binding (audited); creates a new row, old becomes inactive |
| "Clear out bad audit rows" | Never — retention policy only, never operator-directed delete |

## Gaps slated for remediation

| # | Gap | Proposal |
|---|---|---|
| R1 | Dedicated `/operations/reset-center` tile that surfaces only the safe reset actions in one page with consistent confirm flow | UI-only addition |
| R2 | Admin MFA reset (also listed as B1) | Covered in `BROKEROS_RESPONSIBILITY_MATRIX.md` |
| R3 | Tenant-level "invalidate all sessions" (safe because non-destructive) | `POST /api/tenants/:id/sessions/revoke` — audit `CRIT` |

## Summary
Reset surface is conservative by design. The conservative posture is correct for a broker-operated SaaS product. The gaps above are convenience additions, not safety additions.
