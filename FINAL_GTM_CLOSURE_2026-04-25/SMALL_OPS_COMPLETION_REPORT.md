# Small Ops Completion Report

**Date:** 2026-04-25
**Blocker:** D — Two operational shortcuts were missing: clear cached symbol map; invalidate every session under a tenant.

## New smart actions in `/api/actions`
- File: [aeronex-api/src/app/api/actions/route.ts](aeronex-api/src/app/api/actions/route.ts)

### `clear-symbol-cache`
- Severity: `INFO`.
- Effect: touches `Tenant.lastActivity` to force downstream symbol-map refresh on next subscribe; writes audit row.
- Auth: same RBAC as other actions (INFRAOS_WRITE / BROKER_ADMIN where applicable).

### `invalidate-tenant-sessions`
- Severity: `CRIT` (added to the CRIT list in the action handler).
- Body: `{ tenantId, reason }`.
- Effect: `prisma.session.deleteMany({ where: { user: { tenantId } } })` — kills every active session under the tenant.
- Audit: `CRIT` row with reason, tenantId, and revoked count.

## Already covered by existing surfaces
- **Retest tenant binding** — already shipped in the prior feed/LP pass (`/api/tenants/[id]/feed-bindings/[id]/retest` + `/api/tenants/[id]/lp-bindings/[id]/retest`); no further work needed.
- **Recent operational errors view** — covered by the existing `/api/audit-logs` (filter `severity in [WARN,CRIT]`), `/api/activity`, and `/api/incidents`. The InfraOS audit page already surfaces this. No new endpoint required for lock.

## Unauthenticated probe
```
POST http://localhost:4103/api/actions -> 403
```

## Status: CLOSED
Both small ops shortcuts are wired with audit and RBAC. The two existing surfaces cover the remaining items in the original list.
