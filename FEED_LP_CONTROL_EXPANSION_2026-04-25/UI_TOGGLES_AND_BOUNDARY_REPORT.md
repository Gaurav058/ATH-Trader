# UI Toggles & Realm Boundary Report

## Toggle Inventory (intended UX)

| UI Surface                               | Realm    | Control                          | Backing API                                                                | State today |
|------------------------------------------|----------|----------------------------------|-----------------------------------------------------------------------------|-------------|
| InfraOS → Trading → Feed Bridge          | INFRAOS  | Provider enable/disable switch   | `PATCH /api/feed-providers/[id] { enabled }`                                | ✅ wired (pre-existing) |
| InfraOS → Trading → Feed Bridge          | INFRAOS  | Provider connection-test button  | `POST /api/feed-providers/[id]/connection-test`                             | ✅ wired |
| InfraOS → Trading → LP Bridge            | INFRAOS  | LP enable/disable switch         | `PATCH /api/lps/[id] { enabled }` (NEW field handled — UI flip required)    | ⚠ UI field mapping needs to be switched from `state` to `enabled`; API ready |
| InfraOS → Trading → LP Bridge            | INFRAOS  | LP connection-test button        | `POST /api/lps/[id]/connection-test` (NEW)                                  | ⚠ UI button to be added; API ready |
| InfraOS → Tenants → [id] → Feed Bindings | INFRAOS  | Add / remove binding             | `POST` / `DELETE /api/tenants/[id]/feed-bindings…`                          | ✅ wired |
| InfraOS → Tenants → [id] → Feed Bindings | INFRAOS  | Soft enable/disable binding      | needs `isActive` column                                                     | ❌ deferred |
| InfraOS → Tenants → [id] → Feed Bindings | INFRAOS  | Retest binding                   | `POST .../feed-bindings/[providerId]/retest` (NEW)                          | ⚠ UI button to be added; API ready |
| InfraOS → Tenants → [id] → LP Bindings   | INFRAOS  | Add / remove / policy edit       | `POST / PATCH / DELETE /api/tenants/[id]/lp-bindings…`                      | ✅ wired |
| InfraOS → Tenants → [id] → LP Bindings   | INFRAOS  | Retest binding                   | `POST .../lp-bindings/[lpId]/retest` (NEW)                                  | ⚠ UI button to be added; API ready |
| Broker → Risk → Feed Status              | BROKER   | View own bindings                | `GET /api/tenants/[ownTenantId]/feed-bindings` (read-realm extension needed) | ⚠ flagged |
| Broker → Risk → Feed Status              | BROKER   | Retest button                    | `POST .../feed-bindings/[providerId]/retest` (NEW)                          | ⚠ UI button to be added; API ready |
| Broker → Risk → LP Status                | BROKER   | View own LP bindings             | `GET /api/tenants/[ownTenantId]/lp-bindings` (read-realm extension needed)   | ⚠ flagged |
| Broker → Risk → LP Status                | BROKER   | Retest button                    | `POST .../lp-bindings/[lpId]/retest` (NEW)                                  | ⚠ UI button to be added; API ready |
| Broker → Risk → Feed/LP Status           | BROKER   | Soft enable/disable own binding  | needs `isActive` column                                                     | ❌ deferred |
| Client                                   | CLIENT   | (none)                           | —                                                                            | ✅ no surface exists |

## Realm Boundary Map

```
CLIENT  ─────────────────►  Client trading surfaces only.   No /api/feed-providers, /api/lps, /api/tenants/* visibility.
BROKER  ─────────────────►  Read own tenant + retest own bindings.   Cannot mutate registry or other tenants.
INFRAOS ─────────────────►  Full master plane: registry, bindings, retest, connection-test, audit, secrets metadata.
```

Hard rules wired in code:
1. Realm filter at every endpoint (`authorize({ realms })`).
2. Tenant scope guard on shared retest endpoints (`if BROKER && tenantId !== id → 403`).
3. Sanitizers on every provider response.
4. Twelve-only PROD law inside provider mutation paths.
5. Refuse-last-Twelve-binding inside DELETE handler.
6. Failover-block in PROD inside PATCH handler.
7. Audit on every mutating handler.

## Confirmation Modal Rules (UI spec)

| Action                                                  | Modal? | Severity       |
|---------------------------------------------------------|--------|----------------|
| Disable feed provider globally                          | Yes    | WARN           |
| Disable LP globally                                     | Yes    | WARN           |
| Delete tenant feed binding                              | Yes — show "this is the only PROD provider" warning when applicable | WARN |
| Delete tenant LP binding                                | Yes    | WARN           |
| Run retest                                              | No (non-destructive) | INFO if pass / WARN if fail |
| Run connection-test                                     | No (non-destructive) | INFO if pass / WARN if fail |
| Edit LP routePolicy                                     | Yes (numeric weight change) | INFO |

## Banner / Empty-State Rules

| Condition                                                  | UI must render                                                      |
|------------------------------------------------------------|----------------------------------------------------------------------|
| Tenant has no feed binding                                  | "No feed configured for this tenant" empty state                     |
| Tenant has no LP binding                                    | "No liquidity route configured for this tenant" empty state          |
| Provider globally disabled                                  | Red banner across every screen referring to the provider            |
| LP `state === "DOWN"`                                       | Red banner on LP Bridge + on tenant binding rows that use it        |
| Last successful retest > 60 minutes ago (when columns land) | Yellow banner "binding not recently verified"                       |
| Twelve-only PROD law violation attempted                    | Toast + audit log entry; UI never lets a non-twelve provider be saved in PROD |

## Realm Boundary — Negative Cases

| Attempted action                                             | Result      |
|---------------------------------------------------------------|-------------|
| Client logs in and visits `/trading/feed-bridge`              | 403 / blank — no client surface exists for this |
| Broker A POSTs retest on Broker B's tenant                    | 403 with explicit "Tenant scope mismatch" |
| Broker tries to PATCH `/api/lps/[id]` `{ enabled: false }`    | 403 — INFRAOS-only |
| Broker tries to POST a new LP binding on own tenant           | 403 — INFRAOS-only (governance-stricter than typical multi-tenant SaaS) |
| Anyone GETs raw `credentialRef` value                          | Field is sanitized to a presence boolean + last-update timestamp |

## Pending UI Work (does not block governance)
1. Wire the `enabled` field on InfraOS LP Bridge toggle (currently uses `state`).
2. Add **Connection Test** button on InfraOS LP Bridge tile.
3. Add **Retest** button on InfraOS tenant feed binding rows and LP binding rows.
4. Add **Retest** button on Broker Risk → Feed Status / LP Status.
5. Surface "no live FIX/REST heartbeat" honesty banner in LP retest modal.
6. (Once `isActive` columns land) Add Broker-side soft on/off toggle on own tenant bindings.
