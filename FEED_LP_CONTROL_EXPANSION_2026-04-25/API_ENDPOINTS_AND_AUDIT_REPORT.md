# API Endpoints, Realm Guards & Audit Report

## Convention
- All mutating handlers run through `authorize(req, { realms, roles })` returning `AuthCtx | NextResponse`.
- All mutations write `audit({ actorId, actorRealm, action, target, severity, message })` before returning.
- Sanitizers (`sanitizeFeedProvider`, `auditSafeProviderPayload`, etc.) prevent any raw secret from being returned or logged.
- Twelve-only PROD law is enforced inside the handler before mutation.

## Endpoint Table — Feed Plane

| Endpoint                                                  | Methods | Realms allowed                          | Roles                              | Tenant guard | Audited | Twelve-only law | Notes |
|------------------------------------------------------------|---------|------------------------------------------|------------------------------------|--------------|---------|-----------------|-------|
| `/api/feed-providers`                                     | GET, POST | INFRAOS                                | INFRAOS_WRITE on POST              | n/a          | ✅ on POST | ✅ on POST | registry create |
| `/api/feed-providers/[id]`                                | GET, PATCH | INFRAOS                              | INFRAOS_WRITE on PATCH             | n/a          | ✅ on PATCH | ✅ on PATCH | enabled / state / failover |
| `/api/feed-providers/[id]/connection-test`                | POST    | INFRAOS                                  | INFRAOS_WRITE                      | n/a          | ✅      | n/a (read-only probe) | real probe |
| `/api/tenants/[id]/feed-bindings`                         | GET, POST | INFRAOS                                | INFRAOS_WRITE on POST              | n/a (INFRAOS) | ✅ on POST | ✅ on POST | binding create |
| `/api/tenants/[id]/feed-bindings/[providerId]`            | DELETE  | INFRAOS                                  | INFRAOS_WRITE                      | n/a          | ✅      | ✅ (last-Twelve hard lock) | binding delete |
| **`/api/tenants/[id]/feed-bindings/[providerId]/retest`** | POST    | INFRAOS, BROKER                          | INFRAOS_WRITE ∪ BROKER_ADMIN       | ✅ broker tenant scope | ✅ | n/a (probe) | **NEW** |

## Endpoint Table — LP Plane

| Endpoint                                                  | Methods | Realms allowed                          | Roles                              | Tenant guard | Audited | Notes |
|------------------------------------------------------------|---------|------------------------------------------|------------------------------------|--------------|---------|-------|
| `/api/lps`                                                | GET, POST | INFRAOS                                | INFRAOS_WRITE on POST              | n/a          | ✅ on POST | registry create |
| `/api/lps/[id]`                                           | GET, PATCH, DELETE | INFRAOS                       | INFRAOS_WRITE on mutate            | n/a          | ✅ on mutate | **PATCH now accepts `enabled` boolean** |
| **`/api/lps/[id]/connection-test`**                       | POST    | INFRAOS                                  | INFRAOS_WRITE                      | n/a          | ✅      | **NEW** — honest persisted-state probe |
| `/api/tenants/[id]/lp-bindings`                           | GET, POST | INFRAOS                                | INFRAOS_WRITE on POST              | n/a          | ✅ on POST | binding create |
| `/api/tenants/[id]/lp-bindings/[lpId]`                    | PATCH, DELETE | INFRAOS                            | INFRAOS_WRITE                      | n/a          | ✅      | routePolicy edit + delete |
| **`/api/tenants/[id]/lp-bindings/[lpId]/retest`**         | POST    | INFRAOS, BROKER                          | INFRAOS_WRITE ∪ BROKER_ADMIN       | ✅ broker tenant scope | ✅ | **NEW** |

## Audit Lines (sample shape)

| Action                            | severity | message template |
|-----------------------------------|----------|------------------|
| Feed provider PATCH `enabled=false` | WARN  | `Feed provider <key> globally DISABLED` |
| Feed provider PATCH `enabled=true`  | INFO  | `Feed provider <key> globally ENABLED` |
| Feed provider connection-test       | INFO/WARN | `Provider connection test: <key> (<status>)` |
| LP PATCH `enabled=false`            | WARN  | `LP <name> disabled (state=DOWN)` |
| LP PATCH `enabled=true`             | INFO  | `LP <name> enabled (state=RUNNING)` |
| LP connection-test                  | INFO/WARN | `LP connection test: <name> (<status>)` |
| Tenant feed binding retest          | INFO/WARN | `Feed binding retest by <actorLabel>: <providerKey> (<status>)` |
| Tenant LP binding retest            | INFO/WARN | `LP binding retest by <actorLabel>: <lpName> (<status>)` |
| Tenant feed binding DELETE          | WARN  | `Feed binding removed: <providerKey>` |

`<actorLabel>` is `"InfraOS"` when `ctx.realm === "INFRAOS"`, else `"Broker:<tenantId>"`.

## Validation Probes (post-build)

| Probe                                                                                  | Expected | Observed |
|-----------------------------------------------------------------------------------------|----------|----------|
| `POST /api/lps/LP-01/connection-test` (no auth)                                         | 401/403  | 403 ✅   |
| `POST /api/tenants/BRK-1001/feed-bindings/FP-TD1/retest` (no auth)                      | 401/403  | 403 ✅   |
| `POST /api/tenants/BRK-1001/lp-bindings/LP-01/retest` (no auth)                         | 401/403  | 403 ✅   |
| `next build` route table includes the three new endpoints                               | yes      | yes ✅   |
| All four PM2 apps online after restart                                                  | yes      | yes ✅   |

## Negative-Path Coverage (by code inspection)

| Attack                                                                                   | Defence                                                            |
|-------------------------------------------------------------------------------------------|--------------------------------------------------------------------|
| BROKER tries to retest another tenant's binding                                           | `if (ctx.realm === "BROKER" && ctx.tenantId !== id) return 403`    |
| CLIENT tries to hit any feed/LP endpoint                                                  | realm filter rejects                                               |
| Anyone tries to read raw secret                                                           | `sanitizeFeedProvider` strips                                      |
| BROKER tries to DELETE / POST to tenant binding                                           | INFRAOS-only realm filter                                          |
| BROKER tries to PATCH global LP / provider                                                | INFRAOS-only realm filter                                          |
| Removing the only PROD Twelve binding                                                     | DELETE handler refuses with explicit reason                        |
| Failover provider-switch in PROD                                                          | PATCH handler refuses                                              |
| Spoofed provider key (non-twelve) in PROD                                                 | POST/PATCH refuses with `Twelve-only law` error                    |
