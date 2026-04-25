# API ↔ Backend Reflection Matrix

**Date:** 2026-04-25
**Purpose:** For each user action, where it lands in the backend, and how state reflects across portals.

| User action | Origin portal | API endpoint | Persistence | Reflected in InfraOS | Reflected in Broker | Reflected in Client | Audit |
|---|---|---|---|---|---|---|---|
| Login | All 3 | `/api/auth/[...nextauth]` | `User`, `Session`, `LoginEvent` | `/login-events`, `/audit` | `/governance/audit` | `/settings/security` (devices) | LoginEvent + AuditEntry |
| Change password | All 3 | `POST /api/me/change-password` | `User.password` | `/audit` | `/governance/audit` | `/settings/security` | CRIT |
| Enroll 2FA | All 3 | `POST /api/me/2fa` | `User.twoFactor*` | `/audit` | `/governance/audit` | `/settings/security` | CRIT |
| Submit KYC (client self-service) | Client | `POST /api/me/kyc` | `KycSubmission`, `Client.kycStatus` | tenant compliance widget | `/clients/[id]/kyc` queue | `/settings/kyc` status badge | CRIT |
| Approve/Reject KYC | Broker | `POST /api/clients/[id]/kyc` | `Client.kycStatus`, audit row | tenant compliance | `/governance/compliance`, `/clients/[id]` | client home badge | CRIT |
| Reset client password | Broker | `POST /api/clients/[id]/reset-password` | `User.password` | `/audit` | client detail | client receives email/notice | WARN |
| Reset client MFA | Broker | `POST /api/clients/[id]/reset-mfa` | `User.twoFactor*` cleared | `/audit` | client detail | client must re-enrol | CRIT (reason ≥4) |
| Revoke client sessions | Broker | `POST /api/clients/[id]/revoke-sessions` | `Session` rows deleted | `/audit` | client detail | client logged out | CRIT (reason ≥4) |
| Open trade | Client | `POST /api/trades` | `Trade` | `/activity`, `/audit` | `/trades`, `/trades/[id]` | `/positions`, `/terminal` | CRIT |
| Close trade | Client / Broker | `POST /api/trades/[id]/close` | `Trade.status`, P&L | `/activity`, `/audit` | `/trades/history` | `/positions` history | CRIT |
| Bulk close trades | Broker | `POST /api/trades/bulk-close` | `Trade[]` | `/activity`, `/audit` | `/trades/actions` | `/positions` updated | CRIT |
| Initiate deposit | Client | `POST /api/money/deposits` | `Deposit (PENDING)` | `/activity` | `/money/deposits` queue | `/transactions` | WARN |
| Approve/Reject deposit | Broker | `PATCH /api/money/deposits/[id]` | `Deposit.status`, balance credit | `/activity`, `/audit` | `/money/deposits/[id]` | `/transactions` updated | CRIT |
| Initiate withdrawal | Client | `POST /api/money/withdrawals` | `Withdrawal (PENDING)` | `/activity` | `/money/withdrawals` queue | `/transactions` | WARN |
| Approve/Reject withdrawal | Broker | `PATCH /api/money/withdrawals/[id]` | `Withdrawal.status`, balance debit | `/activity`, `/audit` | `/money/withdrawals/[id]` | `/transactions` updated | CRIT |
| Apply credit / adjustment | Broker | `POST /api/money/credits` | `Credit`, balance | `/activity`, `/audit` | `/money/credits` history | `/transactions` updated | CRIT (reason ≥6) |
| Create tenant | InfraOS | `POST /api/tenants` | `Tenant` | `/tenants` list | n/a (new) | n/a (new) | CRIT |
| Edit tenant lifecycle | InfraOS | `PATCH /api/tenants/[id]` | `Tenant.status` | `/tenants/[id]` | broker auth gates per status | client may be blocked | CRIT |
| Toggle tenant feature | InfraOS | `PATCH /api/tenants/[id]/features` | `TenantFeatureFlag` | `/tenants/[id]` | feature visibility | feature visibility | CRIT |
| Bind feed provider | InfraOS | `POST /api/tenants/[id]/feed-bindings` | `TenantFeedBinding` | `/config/bindings` | `/symbols`/quotes change | quote stream change | CRIT (Twelve-only PROD) |
| Bind LP | InfraOS | `POST /api/tenants/[id]/lp-bindings` | `TenantLpBinding` | `/config/bindings` | LP visibility | n/a | CRIT |
| Test feed connection | InfraOS / Broker | `GET /api/feed-providers/[id]/connection-test` | none (probe) | result rendered | result rendered | n/a | INFO |
| Smart action `freeze-all-clients` | InfraOS | `POST /api/actions` | bulk `Client.status` | `/activity`, `/audit`, `/operations/incidents` | client locks | client locked out | CRIT |
| Smart action `emergency-freeze` | InfraOS | `POST /api/actions` | tenant suspended + clients/accounts frozen + SEV1 incident | full cascade | broker locked out | client locked out | CRIT |
| Smart action `clear-symbol-cache` | InfraOS | `POST /api/actions` | `Tenant.lastActivity` touched | `/activity` | quotes refresh | quotes refresh | INFO |
| Smart action `invalidate-tenant-sessions` | InfraOS | `POST /api/actions` | bulk `Session` delete | `/activity`, `/audit` | broker logged out | client logged out | CRIT |
| Update master config switch | InfraOS | `POST /api/config/system` | `SystemConfig` | `/config/system`, `/audit` | reflected on next request | reflected on next request | CRIT |
| Submit support ticket | Client / Broker | `POST /api/tickets` | `Ticket` | `/operations/notifications` | `/support` | `/support/tickets` | INFO |
| Open incident | InfraOS | `POST /api/incidents` | `Incident` | `/operations/incidents` | banner / read-only | n/a | WARN |
| Update risk policy | InfraOS / Broker | `PATCH /api/risk/policy` | `RiskPolicy` | `/operations/risk-engine` | `/risk-engine` | indirect | CRIT |
| Recompute margin | InfraOS / Broker | `POST /api/risk/recompute` | derived state | `/audit` | `/risk-engine` | `/positions` margin | WARN |

**Notes**
- Every CRIT row writes a row in `AuditEntry` and is queryable through `/api/audit`.
- Realm + tenant filters apply to every read; nothing crosses tenant boundaries.
- InfraOS sees the union; Broker sees own tenant; Client sees own user/account scope.
