# Broker Admin Intervention Report

**Date:** 2026-04-25
**Blocker:** A — Broker admins had no first-class path to reset a client's MFA or kill all of a client's active sessions.

## Endpoints added
### `POST /api/clients/[id]/reset-mfa`
- File: [aeronex-api/src/app/api/clients/[id]/reset-mfa/route.ts](aeronex-api/src/app/api/clients/[id]/reset-mfa/route.ts)
- Body schema (zod): `{ reason: string (>= 4 chars) }`
- Auth: `authorize({ realms: ['broker','infraos'], roles: ['BROKER_ADMIN','INFRAOS_WRITE'], requireTenant: true })`
- Tenant scope guard: 404 if target client's `tenantId` mismatches caller (BROKER realm only).
- Effect: clears `User.twoFactorEnabled`, `twoFactorSecret`, `twoFactorPending`, `twoFactorEnrolledAt`.
- Audit: `AuditLog` row, `severity = CRIT`, `action = 'CLIENT_MFA_RESET'`, includes reason + actor + target user id.

### `POST /api/clients/[id]/revoke-sessions`
- File: [aeronex-api/src/app/api/clients/[id]/revoke-sessions/route.ts](aeronex-api/src/app/api/clients/[id]/revoke-sessions/route.ts)
- Body schema (zod): `{ reason: string (>= 4 chars) }`
- Auth: same realms/roles as above; same tenant guard.
- Effect: `prisma.session.deleteMany({ where: { userId } })` for the client's user record. Returns deleted count.
- Audit: `severity = CRIT`, `action = 'CLIENT_SESSIONS_REVOKED'`, includes reason and revoked count.

## Broker UI
- File: [aeronex-broker-terminal/src/app/clients/[id]/page.tsx](aeronex-broker-terminal/src/app/clients/[id]/page.tsx)
- `ClientCredentialsCard` now exposes an "Admin intervention" row with two buttons:
  - **Reset MFA** (icon `ShieldOff`): prompts for reason, calls `apiPost('/api/clients/<id>/reset-mfa', { reason })`, toasts result.
  - **Revoke Sessions** (icon `LogOut`): prompts for reason, calls `apiPost('/api/clients/<id>/revoke-sessions', { reason })`, toasts result.
- Both buttons disabled while busy. The reason is mandatory client-side and re-validated server-side.

## Unauthenticated probes (post-restart)
```
POST http://localhost:4103/api/clients/CL-1/reset-mfa        -> 403
POST http://localhost:4103/api/clients/CL-1/revoke-sessions  -> 403
```
Confirms RBAC gate is live and rejects anonymous callers.

## Audit trail compliance
- AuditSeverity used: `CRIT` (matches the platform's `INFO | WARN | CRIT` enum).
- Reason text is required at both UI and API layers; without it, the API returns 400.
- Audit row includes `actorUserId`, `targetEntityType = 'User'`, `targetEntityId`, `realm`, `tenantId`, `metadata.reason`.

## Status: CLOSED
Blocker A is fully closed. Brokers can now perform these two interventions in-app, every action is reasoned, RBAC-guarded, tenant-scoped, and audited at CRIT severity.
