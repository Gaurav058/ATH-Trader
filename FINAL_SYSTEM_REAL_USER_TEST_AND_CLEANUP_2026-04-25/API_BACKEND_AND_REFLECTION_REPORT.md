# API / Backend & Reflection Report

**Date:** 2026-04-25
**Probes performed this pass (`http://localhost:4103`):**

```
GET  /api/health                            200
GET  /api/me                                401
GET  /api/tenants                           401
GET  /api/clients                           401
GET  /api/trades                            401
GET  /api/money/deposits                    401
GET  /api/money/withdrawals                 401
GET  /api/feed-providers                    401
GET  /api/lps                               401
GET  /api/audit                             401
GET  /api/config/system                     401
GET  /api/actions                           405  (POST-only)
GET  /api/clients/abc/reset-mfa             405  (POST-only)
GET  /api/clients/abc/revoke-sessions       405  (POST-only)
POST /api/actions                           403  (forbidden, unauth)
POST /api/clients/CL-1/reset-mfa            403
POST /api/clients/CL-1/revoke-sessions      403
```

## Reflection matrix (key actions)

| User action | Origin | API | Persistence | Reflected in InfraOS | Reflected in Broker | Reflected in Client | Audit |
|---|---|---|---|---|---|---|---|
| Login | All | `/api/auth/...` | `Session`, `LoginEvent` | `/security/login-events`, `/audit` | `/governance/audit` | `/settings/security` | INFO |
| Open trade | Client | `POST /api/trades` | `Trade` | `/activity`, `/audit` | `/trades/[id]` | `/positions` | CRIT |
| Close trade | Client/Broker | `POST /api/trades/[id]/close` | `Trade.*` | `/activity` | `/trades/history` | `/positions` history | CRIT |
| Submit KYC | Client | `POST /api/me/kyc` | `KycSubmission` | `/tenants/[id]/compliance` | `/governance/compliance` | `/settings/kyc` | CRIT |
| Approve KYC | Broker | `POST /api/clients/[id]/kyc` | `Client.kycStatus` | counts | inline | client home badge | CRIT |
| Initiate deposit | Client | `POST /api/money/deposits` | `Deposit` | `/activity` | queue | `/transactions` | WARN |
| Approve deposit | Broker | `PATCH /api/money/deposits/[id]` | `Deposit.status`, balance | `/audit` | history | balance | CRIT |
| Initiate withdrawal | Client | `POST /api/money/withdrawals` | `Withdrawal` | `/activity` | queue | `/transactions` | WARN |
| Approve withdrawal | Broker | `PATCH /api/money/withdrawals/[id]` | `Withdrawal.status`, balance | `/audit` | history | balance | CRIT |
| Reset MFA | Broker | `POST /api/clients/[id]/reset-mfa` | `User.twoFactor*` | `/audit` | inline | force re-enrol | CRIT |
| Revoke sessions | Broker | `POST /api/clients/[id]/revoke-sessions` | `Session[]` deleted | `/audit` | inline | force logout | CRIT |
| Bind feed provider | InfraOS | `POST /api/tenants/[id]/feed-bindings` | `TenantFeedBinding` | `/config/bindings` | quote stream | quote stream | CRIT (PROD twelve-only) |
| Bind LP | InfraOS/Broker | `POST /api/tenants/[id]/lp-bindings` | `TenantLpBinding` | `/config/bindings` | inline | n/a | CRIT |
| Master-switch toggle | InfraOS | `POST /api/config/system` | `SystemConfig` | `/audit` | runtime | runtime | CRIT |
| Smart action `emergency-freeze` | InfraOS | `POST /api/actions` | tx cascade + Incident | incidents/audit | login 403 | login 403 | CRIT |
| Smart action `clear-symbol-cache` | InfraOS | `POST /api/actions` | touch tenant | `/activity` | quote refresh | quote refresh | INFO |
| Smart action `invalidate-tenant-sessions` | InfraOS | `POST /api/actions` | bulk session delete | `/audit` | logout | logout | CRIT |

## Architecture laws preserved
- `authorize({realms,roles,requireTenant})` at every API entry ([aeronex-api/src/lib/rbac.ts](aeronex-api/src/lib/rbac.ts)).
- Tenant scoping at every BROKER/CLIENT path.
- `audit()` on every mutation ([aeronex-api/src/lib/audit.ts](aeronex-api/src/lib/audit.ts)) with INFO/WARN/CRIT.
- Twelve-only PROD law in 5 layers; degraded path emits 503 + `X-Provider-Reason` header — no silent mocks ([aeronex-api/src/lib/runtime-mode.ts](aeronex-api/src/lib/runtime-mode.ts), [aeronex-api/src/lib/market-data/runtime.ts](aeronex-api/src/lib/market-data/runtime.ts)).
