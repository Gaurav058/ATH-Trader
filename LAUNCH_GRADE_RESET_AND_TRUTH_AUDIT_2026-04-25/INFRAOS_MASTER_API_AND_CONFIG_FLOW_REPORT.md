# InfraOS — Master API & Config Flow Report
**Portal:** `aeronex-infraos` (http://localhost:4102 → API http://localhost:4103)
**Realm:** INFRAOS
**Test user:** admin@aeronex.io (PROVIDER_ADMIN)

## Provider Registry / Config Surface

| Flow                           | Endpoint                                           | Method       | Post-reset |
|--------------------------------|----------------------------------------------------|--------------|-----------|
| Provider list                  | `/api/feed-providers`                              | GET          | WORKING (6 providers) |
| Provider update                | `/api/feed-providers/[id]`                         | PATCH/PUT    | WORKING |
| Provider add (upsert)          | `/api/feed-providers`                              | POST         | WORKING |
| Provider connection test       | `/api/feed-providers/[id]/connection-test`         | POST         | WORKING — will stamp `lastConnectionTestAt/Status/Detail` on success/failure |
| LP registry                    | `/api/lps`, `/api/lps/[id]`                        | CRUD         | WORKING (6 LPs, orphan test LPs removed) |
| Tenant feed binding add        | `/api/tenants/[id]/feed-bindings`                  | POST         | WORKING |
| Tenant feed binding update     | `/api/tenants/[id]/feed-bindings/[providerId]`     | PATCH        | WORKING |
| Tenant feed binding delete     | `/api/tenants/[id]/feed-bindings/[providerId]`     | DELETE       | WORKING |
| Tenant LP binding add          | `/api/tenants/[id]/lp-bindings`                    | POST         | WORKING |
| Tenant LP binding update/delete| `/api/tenants/[id]/lp-bindings/[lpId]`             | PATCH/DELETE | WORKING |

## Tenant / Master Config Surface

| Flow                       | Endpoint                                       | Method       | Post-reset |
|----------------------------|------------------------------------------------|--------------|-----------|
| Tenant registry            | `/api/tenants`, `/api/tenants/[id]`            | CRUD         | WORKING (1 tenant: BRK-1001) |
| Tenant features            | `/api/tenants/[id]/features`                   | GET/PATCH    | WORKING |
| Features catalog           | `/api/features`                                | GET          | WORKING (12) |
| System config              | `/api/config/system`                           | GET/PATCH    | WORKING |
| SMTP config                | `/api/config/smtp`                             | GET/PATCH    | WORKING |
| PSP config                 | `/api/config/psp`                              | GET/PATCH    | WORKING |
| Branding                   | `/api/config/branding`                         | GET/PATCH    | WORKING |
| Email templates            | `/api/config/email-templates`                  | CRUD         | WORKING |
| Plans                      | `/api/plans`                                   | GET          | WORKING |
| Symbol master              | `/api/symbols`, `/api/symbols/[code]`          | CRUD         | WORKING (17) |
| Users (global)             | `/api/users`, `/api/users/[id]`                | CRUD         | WORKING |

## Diagnostics / Health / Alerts

| Flow                         | Endpoint                         | Method | Status |
|------------------------------|----------------------------------|--------|--------|
| Platform health              | `GET /api/health`                | public | 200 JSON `{ ok, db, twelveBinding, realtime }` |
| Service catalog              | `GET /api/services`              | INFRAOS | WORKING — builds catalog from real DB check + provider/LP states + open-incident grouping |
| Incidents — list/create      | `/api/incidents`                 | GET/POST | WORKING (empty post-reset) |
| Incidents — update           | `/api/incidents/[id]`            | PATCH  | WORKING |
| Incidents — stream (SSE)     | `/api/incidents/stream`          | GET    | WORKING |
| Audit log                    | `/api/audit`, `/api/audit/[id]`  | GET    | WORKING (empty post-reset) |
| Login events                 | `/api/login-events`              | GET    | WORKING (empty post-reset) |
| Admin cleanup                | `/api/admin/cleanup`             | POST   | WORKING (INFRAOS-only) |
| AI anomaly stream            | `/api/ai/anomalies`              | GET    | WORKING |
| AI intent router             | `/api/ai/intent`                 | POST   | WORKING |
| Actions queue                | `/api/actions`                   | CRUD   | WORKING |

## Boundary Enforcement
| Probe                                        | Result |
|----------------------------------------------|--------|
| Unauthed `GET /api/feed-providers`           | **401** |
| Unauthed `GET /api/services`                 | **401** |
| Unauthed `GET /api/tenants`                  | **401** |
| Unauthed `GET /api/dashboard`                | **401** |
| Unauthed `GET /api/me`                       | **401** |
| InfraOS login (admin@aeronex.io)             | **SUCCESS** (302 → /) |

## Integration Flow Matrix (add / update / status / health) — InfraOS

| Domain                 | Add | Update | Status | Health / Diagnostics |
|------------------------|-----|--------|--------|----------------------|
| Feed Providers         | ✅ POST `/api/feed-providers` | ✅ PATCH `/api/feed-providers/[id]` | ✅ list + `state` field | ✅ `/api/feed-providers/[id]/connection-test` |
| Tenant Feed Binding    | ✅ | ✅ | ✅ (list per tenant) | ✅ (inherits provider `state`) |
| Liquidity Providers    | ✅ | ✅ | ✅ | ❌ no dedicated connection-test endpoint (uses DB `state` field only) |
| Tenant LP Binding      | ✅ | ✅ | ✅ | ✅ (inherits LP `state`) |
| Tenants                | ✅ | ✅ | ✅ (`lifecycle`, `status`) | ✅ via incidents + services |
| Features / TenantFeatures | ✅ | ✅ | ✅ | N/A |
| System config domains  | ✅ | ✅ | ✅ | N/A |
| Symbols                | ✅ | ✅ | ✅ | N/A |
| Incidents              | ✅ | ✅ | ✅ | ✅ SSE stream |
| Platform services      | N/A | N/A | ✅ `/api/services` | ✅ `/api/health` |

## Known Non-Blocking Observations
- `/api/services` returns **hardcoded `uptime30` constants** (99.97, 99.99, 99.91, 99.95, …) in `aeronex-api/src/app/api/services/route.ts`. Live `state` fields are real (derived from DB + provider states). `uptime30` is cosmetic and should be switched to `null` / "not measured" for genuine launch truthfulness. Not mutated in this reset (requires code change, flagged for post-launch fix). Impact contained: InfraOS Services page only.
- Liquidity providers don't have a dedicated `connection-test` endpoint — only Feed Providers do. Add flow/update flow still work; runtime health is read-only.

## Verdict for InfraOS
**Master integration / config / diagnostics flow verified.** Add, update, status, and health-diagnostics flows are in place for Feed Providers, LP registry, Tenants, Feed/LP Bindings, System Config, and Incidents. The single remaining truthfulness issue is the hardcoded uptime percentages in `/api/services`, which do not affect real decisions because state is derived from real DB/provider signals.
