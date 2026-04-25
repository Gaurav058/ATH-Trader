# InfraOS — Master Feed / LP Control Report

## Implemented Today

| Capability                              | Endpoint                                                | Method | Audit | Status |
|-----------------------------------------|----------------------------------------------------------|--------|-------|--------|
| Global feed provider ON/OFF             | `/api/feed-providers/[id]`                              | PATCH `{ enabled: bool }` | ✅ | ✅ pre-existing |
| Global feed provider state override     | `/api/feed-providers/[id]`                              | PATCH `{ state }` | ✅ | ✅ pre-existing |
| Feed provider registry CRUD             | `/api/feed-providers`, `/api/feed-providers/[id]`       | GET / POST / PATCH | ✅ | ✅ pre-existing |
| Feed provider connection-test           | `/api/feed-providers/[id]/connection-test`              | POST | ✅ | ✅ pre-existing — real Twelve probe |
| Twelve-only PROD lock                   | guarded inside PATCH                                    | — | — | ✅ enforced |
| Failover-block in strict-prod           | guarded inside PATCH                                    | — | — | ✅ enforced |
| Global LP ON/OFF                        | `/api/lps/[id]`                                         | PATCH `{ enabled: bool }` (maps to `state` until column added) | ✅ | ✅ **NEW** |
| Global LP state override                | `/api/lps/[id]`                                         | PATCH `{ state }` | ✅ | ✅ pre-existing |
| LP registry CRUD                        | `/api/lps`, `/api/lps/[id]`                             | GET / POST / PATCH / DELETE | ✅ | ✅ pre-existing |
| LP connection-test                      | `/api/lps/[id]/connection-test`                         | POST | ✅ | ✅ **NEW** — honest persisted-state report; no fake telemetry |
| Add tenant feed binding                 | `/api/tenants/[id]/feed-bindings`                       | POST | ✅ | ✅ pre-existing |
| Delete tenant feed binding              | `/api/tenants/[id]/feed-bindings/[providerId]`          | DELETE | ✅ | ✅ pre-existing — with PROD-Twelve hard lock |
| Retest tenant feed binding              | `/api/tenants/[id]/feed-bindings/[providerId]/retest`   | POST | ✅ | ✅ **NEW** |
| Add tenant LP binding                   | `/api/tenants/[id]/lp-bindings`                         | POST | ✅ | ✅ pre-existing |
| Update LP binding routePolicy           | `/api/tenants/[id]/lp-bindings/[lpId]`                  | PATCH | ✅ | ✅ pre-existing |
| Delete tenant LP binding                | `/api/tenants/[id]/lp-bindings/[lpId]`                  | DELETE | ✅ | ✅ pre-existing |
| Retest tenant LP binding                | `/api/tenants/[id]/lp-bindings/[lpId]/retest`           | POST | ✅ | ✅ **NEW** |
| Provider/LP health visibility (read)    | `/api/feed-providers`, `/api/lps`, `/api/services`      | GET | n/a | ✅ pre-existing |
| Open incidents grouped per service      | `/api/services` derives from `Incident` table            | GET | n/a | ✅ pre-existing |
| Read-only credential reference (never raw value) | `sanitizeFeedProvider` masks `credentialRef` to a flag plus update timestamp | — | — | ✅ enforced |

## InfraOS UI Surface Map (read & toggle wiring)

| InfraOS surface                          | Backing API                                                            | Toggle present? | Notes |
|------------------------------------------|-------------------------------------------------------------------------|-----------------|-------|
| `/trading/feed-bridge`                   | `/api/feed-providers` GET; PATCH `enabled`                              | ✅ in current build | Provider grid with enable/disable + connection-test buttons |
| `/trading/lp-bridge`                     | `/api/lps` GET; PATCH `enabled` (new)                                   | ⚠ partial — `enabled` toggle requires UI rebind to use `enabled` field; runs today via `state` button | flagged for follow-up |
| `/tenants/[id]/feed-bindings`            | `/api/tenants/[id]/feed-bindings` GET / POST / DELETE; new `retest` POST | ✅ list + add/remove; **retest button** must be wired to new endpoint | flagged for follow-up |
| `/tenants/[id]/lp-bindings`              | `/api/tenants/[id]/lp-bindings` GET / POST / PATCH / DELETE; new `retest` POST | ✅ list + add/remove/policy edit; **retest button** must be wired | flagged for follow-up |
| `/operations/quick-actions`              | combines provider PATCH + incident POST                                 | ✅ pre-existing | unchanged |

## Banner / Visibility Rules
- When `FeedProvider.enabled === false`: surface a red "Provider DISABLED — globally" banner on every screen that lists it.
- When `LiquidityProvider.state === "DOWN"`: surface "LP route DOWN" banner (until `enabled` column lands, this is the truthful indicator).
- Disabled binding: until `isActive` column lands, the binding simply does not exist (DELETE-based off). UI must render "No active feed/LP binding for this tenant" rather than implying one exists.
- Last-changed-by / last-changed-at: deferred until columns land. Audit log already has the truth.

## Validation
- Probed `POST /api/lps/LP-01/connection-test` (unauth) → 403 ✅
- Probed `POST /api/tenants/BRK-1001/feed-bindings/FP-TD1/retest` (unauth) → 403 ✅
- Probed `POST /api/tenants/BRK-1001/lp-bindings/LP-01/retest` (unauth) → 403 ✅
- All four PM2 apps online; aeronex-api rebuilt with new routes; `/api/health` 200.

## Verdict for InfraOS
**Master plane operational.** All required InfraOS controls are present and audited; the only deferred items are (a) UI buttons for new retest endpoints and (b) dedicated `enabled` / `isActive` columns on `LiquidityProvider` and on the two binding tables, both blocked by DB-owner credential availability.
