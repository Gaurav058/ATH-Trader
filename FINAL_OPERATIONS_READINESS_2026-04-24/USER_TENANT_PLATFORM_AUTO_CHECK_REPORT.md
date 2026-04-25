# USER / TENANT / PLATFORM AUTO-CHECK REPORT
Operational health rollup.

## A. User health checks

| Check | Data source | Endpoint | Where surfaced |
|---|---|---|---|
| Active / inactive status | `User.status` / `Client.status` | `GET /api/clients`, `GET /api/users` | `/governance/users`, `/security/access` |
| Login status (signed-in sessions) | `Session` rows | `GET /api/users/:id/sessions` (infra), `GET /api/me/sessions` (self) | `/settings/security`, `/security/access` |
| MFA state (enrolled / not) | `User.twoFactorEnabled` | `GET /api/users` | `/security/access` |
| Lock status | `User.status=LOCKED` (status enum) | `GET /api/users` | `/security/access` |
| Password reset required | `User.mustChangePassword` | `GET /api/users` | After prior-pass rotation, all 8 seeded users carry `true` |
| Suspicious activity flag | `User.riskScore`, `Client.riskScore` | `GET /api/clients`, `GET /api/users` | `/governance/compliance` |
| Last login timestamp | `User.lastLoginAt` | Same | Same |

**Status: OPERATIONAL** — every field is persisted and surfaced. Gap: no single "user health probe" endpoint that returns a green/amber/red roll-up per user (documented as gap U1).

## B. Tenant health checks

| Check | Data source | Endpoint | Where surfaced |
|---|---|---|---|
| Lifecycle (active / suspended / maintenance / archived) | `Tenant.lifecycle` | `GET /api/tenants` | `/tenants/registry` |
| Feed binding active | `TenantFeedBinding.isActive`, `isDefault` | `GET /api/tenants/:id/feed-bindings` | `/trading/feed-bridge/:id` |
| Symbols synced | `Symbol.health` field | `GET /api/symbols?health=1` | `/trading/symbols` |
| Services reachable | `GET /api/services` per-service health | `/trading/health` | InfraOS dashboard |
| Route health | HTTP probes to each service | `GET /api/health` | `/trading/health` |
| Trading mode state | `config.system` for tenant + `action` history | `GET /api/tenants/:id`, `GET /api/audit?tenantId=…` | `/tenants/registry`, `/activity` |

**Status: OPERATIONAL** — all fields persisted. Gap: no single `GET /api/tenants/:id/health` aggregator (documented as gap U2).

## C. Platform health checks

| Check | Endpoint | Where surfaced |
|---|---|---|
| API healthy | `GET /api/health` | Health page / external pinger |
| Broker OS healthy | HTTP 200 to `/` (4100) | PM2 + external |
| Client terminal healthy | HTTP 200 to `/` (4101) | PM2 + external |
| InfraOS healthy | HTTP 200 to `/` (4102) | PM2 + external |
| Quote service healthy | `GET /api/quotes?symbols=EURUSD` smoke | `/trading/health` |
| OHLC service healthy | `GET /api/ohlc?symbol=EURUSD&granularity=1m` | `/trading/health` |
| Provider healthy | `GET /api/feed-providers` health + connection-test | `/trading/feed-bridge` |
| Auth healthy | `POST /api/auth/callback/credentials` smoke | `scripts/audit-auth-probe.mjs` |
| DB healthy | `GET /api/health` includes `db.reachable` | Health page |

**Status: OPERATIONAL.** PM2 baseline after the prior pass: all 4 apps online, ↺=1, HTTP smoke 4 × 200.

## D. Trading operational health

| Check | Data source | Endpoint | Where surfaced |
|---|---|---|---|
| Quotes fresh | `X-Provider-*` headers on `/api/quotes` | Banner on terminals | All 3 terminals |
| Symbols valid | `Symbol.health` + `expiresAt` | `GET /api/symbols` | `/trading/symbols` |
| Trade posting healthy | Success rate on `POST /api/trades` | `GET /api/audit?action=ORDER.SUBMIT` | `/risk/trades` |
| Account summary updating | `GET /api/accounts/:id` + last-updated | Account page | Client & Broker |
| History posting healthy | `GET /api/trades?status=CLOSED` | `/risk/trades` |
| Rejected order ratio | Count `ORDER.REJECT` over window | `GET /api/audit?action=ORDER.REJECT` | Ad-hoc query |

**Status: OPERATIONAL.** Gap: no pre-built "rejected order ratio" alert (documented as gap U3 — trivial to add as an alert rule on top of existing audit data).

## E. Consolidated auto-check endpoint — proposed

Today, an operator running an auto-check must hit 6–8 endpoints and stitch them. The recommended addition is a single `GET /api/ops/auto-check?tenantId=…` that returns:

```json
{
  "platform": { "api": "green", "db": "green", "auth": "green" },
  "providers": [{ "providerKey": "twelve-data", "health": "green", "lastTestAt": "…", "latencyMs": 42 }],
  "tenant": { "tenantId": "BRK-1001", "lifecycle": "ACTIVE", "binding": "active", "symbolsFresh": true, "tradingMode": "NORMAL" },
  "users": { "total": 4, "locked": 0, "mustResetPwd": 0, "riskFlagged": 0 },
  "trading": { "quoteAgeMs": 300, "rejectedOrderRatio1h": 0.002 }
}
```

This is documented as gap U4 and can be implemented on top of existing endpoints with no schema change.

## F. Gap summary

| # | Gap | Priority | Notes |
|---|---|---|---|
| U1 | Per-user health roll-up endpoint | Low | Trivial, decorative |
| U2 | Per-tenant health roll-up endpoint | Medium | Reduces operator click-count |
| U3 | Rejected-order-ratio alert rule | Medium | Build on existing audit data |
| U4 | `/api/ops/auto-check` consolidated probe | Medium | High leverage for on-call |

## G. Live evidence (carried from prior pass, still valid)

```
audit-auth-probe.mjs:  login 302 · session 200 · quotes 200 (live EURUSD 1.08738) · trades 200 (T-20260423-259215 open)
twelve-only-negative-test.ts:  5/5 pass
clean-host-staging-probe.ts:  isProdStrict true · BRK-1001 resolves · BRK-1004 blocked reason=non-twelve-provider
PM2:  4/4 online, ↺=1
```

**Operational auto-check status: OPERABLE TODAY, CONSOLIDATION RECOMMENDED.**
