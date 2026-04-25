# Broker OS — Tenant-Scoped Feed / LP Control Report

## What Broker OS Can Do (own tenant only)

| Capability                                              | Endpoint                                                    | Method | Tenant guard | Status |
|---------------------------------------------------------|-------------------------------------------------------------|--------|--------------|--------|
| List own tenant feed bindings (read-only)               | `/api/tenants/[ownTenantId]/feed-bindings`                  | GET    | INFRAOS-only today (read) | ⚠ requires Broker realm read access — see Roadmap |
| List own tenant LP bindings (read-only)                 | `/api/tenants/[ownTenantId]/lp-bindings`                    | GET    | INFRAOS-only today (read) | ⚠ same |
| Retest own tenant feed binding                          | `/api/tenants/[ownTenantId]/feed-bindings/[providerId]/retest` | POST | ✅ INFRAOS + BROKER-own | ✅ **NEW** |
| Retest own tenant LP binding                            | `/api/tenants/[ownTenantId]/lp-bindings/[lpId]/retest`      | POST   | ✅ INFRAOS + BROKER-own | ✅ **NEW** |
| Enable / disable own tenant feed binding (soft toggle)  | needs `isActive` column                                     | —      | —            | ❌ **deferred** (schema migration blocked) |
| Enable / disable own tenant LP binding (soft toggle)    | needs `isActive` column                                     | —      | —            | ❌ **deferred** (schema migration blocked) |
| View list of allowed feed providers                     | proxy through tenant feed bindings GET                      | —      | —            | ⚠ requires Broker GET access |
| View list of allowed LPs                                | proxy through tenant LP bindings GET                        | —      | —            | ⚠ requires Broker GET access |
| Mutate global provider/LP registry                      | —                                                           | —      | INFRAOS-only | ✅ blocked at API |
| Edit raw secrets / credentialRef                        | —                                                           | —      | INFRAOS-only and never raw | ✅ blocked everywhere |
| Edit another tenant's bindings                          | —                                                           | —      | tenant guard rejects     | ✅ blocked (`json403("Tenant scope mismatch")`) |
| Bypass Twelve-only PROD law                             | —                                                           | —      | hard lock at API         | ✅ blocked |
| Activate unsafe fallback                                | —                                                           | —      | failover blocked in PROD | ✅ blocked |

## Tenant Scope Enforcement (verified in code)

In each new route the explicit guard is:

```ts
if (ctx.realm === "BROKER" && ctx.tenantId !== id) {
  return json403("Tenant scope mismatch");
}
```

Combined with the realm filter `realms: ["INFRAOS", "BROKER"]`, a CLIENT realm cannot reach these routes at all (returns 403 from the realm check), and a BROKER realm can only act on their own `tenantId`.

## Broker OS UI Surface Map

| Broker surface             | Read-source                                                  | Toggle present? | Notes |
|----------------------------|---------------------------------------------------------------|-----------------|-------|
| `/risk/feed-status`        | `/api/quotes` freshness + `/api/health.twelveBinding` + tenant binding GET | retest button (new endpoint), no on/off toggle | retest available; on/off requires `isActive` column |
| `/risk/lp-status`          | tenant LP binding GET + LP `state`                            | retest button (new endpoint), no on/off toggle | same |
| `/governance/integrations` | combined view of feed-bindings + lp-bindings                  | view-only        | informational; no destructive controls |
| `/risk/symbols`            | `/api/symbols` GET                                            | view-only        | unchanged |

## What Broker OS Must NEVER See or Do
- ✅ Cannot list other tenants' bindings.
- ✅ Cannot read raw `credentialRef` value (sanitizer masks it provider-wide).
- ✅ Cannot read other providers' raw secrets.
- ✅ Cannot trigger provider-level `connection-test` (InfraOS only) — must use binding-scoped retest.
- ✅ Cannot DELETE own PROD Twelve binding (until soft-toggle column lands; even then, hard lock remains).

## Validation
- New retest endpoints reject unauthenticated callers (403).
- BROKER → INFRAOS-only path returns 403 (tested earlier in audit phase).
- CLIENT → any feed/LP path returns 403.
- Tenant scope mismatch path returns 403 with explicit message.

## Verdict for Broker OS
**Tenant-scoped retest is implemented and audited.** Soft enable/disable on own tenant bindings is **deferred** — it requires `isActive` column on `TenantFeedBinding` / `TenantLPBinding`, blocked by lack of DB-owner credentials at this run. Until those columns land, on/off remains an InfraOS-only DELETE/POST operation, which is governance-stricter (Broker cannot accidentally drop their PROD Twelve binding).
