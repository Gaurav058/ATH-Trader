# 5. API & Backend Support Report

## D1. Endpoints Inventory (90+ routes)

Grouped by domain. All live on `aeronex-api` port 4103, mounted under `/api`.

### Auth / Session

- `POST /api/auth/login` — credential check + `LoginEvent` audit + 2FA challenge.
- `POST /api/auth/logout` — clears HttpOnly cookie.
- `POST /api/auth/2fa` / `/api/auth/2fa/verify` — TOTP setup + verification.
- `POST /api/auth/password-reset` (with `verify` & `complete`).
- `POST /api/auth/csrf` — issues per-request CSRF token; required on every mutation from a browser session.

### Identity

- `GET /api/me` — returns realm-narrowed user object.
- `PATCH /api/me` — **NEW** — self-service profile update (name only). Audited INFO. Email/role/realm/tenantId/2FA explicitly excluded.

### Tenants

- `GET/POST /api/tenants` (INFRAOS realm)
- `GET/PATCH /api/tenants/[id]`
- `GET/PATCH /api/tenants/[id]/features`
- `GET/POST/DELETE /api/tenants/[id]/feed-bindings` (+ retest)
- `GET/POST/DELETE /api/tenants/[id]/lp-bindings` (+ retest)

### Feed Providers / LP / Symbols / Quotes / OHLC

- `GET/POST /api/feed-providers`, `GET/PATCH /api/feed-providers/[id]`, `POST /api/feed-providers/[id]/connection-test`
- `GET/POST /api/lps`, `GET/PATCH /api/lps/[id]`, `POST /api/lps/[id]/connection-test`
- `GET /api/symbols`, `GET /api/quotes`, `GET /api/quotes/stream` (SSE), `GET /api/ohlc`

### Users / Clients / KYC / Accounts / Account Groups

- `GET/POST /api/users`, `GET/PATCH /api/users/[id]`
- `GET/POST /api/clients`, `GET/PATCH /api/clients/[id]`, `POST /api/clients/[id]/reset-password`, `POST /api/clients/bulk-status`
- `GET/POST /api/clients/[id]/kyc`, `PATCH /api/clients/[id]/kyc`
- `GET/POST /api/accounts`, `GET/PATCH /api/accounts/[id]`
- `GET/POST /api/account-groups`, `GET/PATCH /api/account-groups/[id]`

### Trades / Risk

- `GET/POST /api/trades`, `GET /api/trades/[id]`, `POST /api/trades/[id]/close`
- `POST /api/trades/bulk-close`
- `GET /api/trades/floating-pnl`
- `GET /api/risk/exposure`, `GET /api/risk/breaches`

### Money / Ledger

- `GET/POST /api/money/deposits`, `GET/PATCH /api/money/deposits/[id]`
- `GET/POST /api/money/withdrawals`, `GET/PATCH /api/money/withdrawals/[id]`
- `GET/POST /api/money/transfers`
- `GET/POST /api/money/credits`
- `GET /api/transactions`

### Configuration / Branding / Templates

- `GET/POST /api/config/branding`
- `GET /api/config/psp`
- `GET /api/config/system-defaults`
- `GET/POST /api/config/policy/dealing`

### Governance / Activity / Audit / Incidents

- `GET /api/activity`
- `GET /api/audit-logs`
- `GET /api/incidents`, `GET /api/incidents/[id]`
- `GET /api/login-events`

### Operations / Smart Actions

- `POST /api/actions` — single endpoint, 21 action keys (see report 1).
- `GET /api/health` — liveness probe.

### Support / Notifications / AI

- `GET/POST /api/tickets`, `GET/PATCH /api/tickets/[id]`
- `GET/POST /api/notifications`
- `GET /api/ai/anomalies`, `GET /api/ai/help`

## D2. Mutation Discipline

- Every `POST` / `PATCH` / `DELETE` route writes one `audit()` row with `actorUserId`, `actorLabel`, `role`, `action`, `targetType`, `targetId`, `tenantId`, `severity`, `payload`.
- `IncidentSeverity` enum strictly enforced: `SEV1 / SEV2 / SEV3 / SEV4`.
- All numeric responses come from real DB rows; no static fixtures.
- `prisma` is the only data-access layer; no parallel raw SQL except for explicit health checks.

## D3. Tenant-Scope Guard Pattern

```ts
const ctx = await authorize({ realms: ["BROKER"], roles: ["BROKER_ADMIN"] });
if (!isCtx(ctx)) return ctx;
if (target.tenantId !== ctx.tenantId)
  return json403("Tenant scope mismatch");
```

This pattern repeats in every tenant-scoped route. Cross-tenant probes are unit-rejected with 403 and logged.

## D4. Realm Matrix

| Realm    | Allowed routes (representative)                                                                                                                  |
|----------|--------------------------------------------------------------------------------------------------------------------------------------------------|
| CLIENT   | `/api/me`, `/api/quotes`, `/api/ohlc`, `/api/trades` (own), `/api/money/*` (own), `/api/watchlist`, `/api/tickets` (own), `/api/notifications` |
| BROKER   | All CLIENT routes for own tenant + `/api/users`, `/api/clients/*`, `/api/accounts/*`, `/api/trades/bulk-close`, `/api/money/*` (queue), `/api/tenants/[ownId]/*-bindings/.../retest` |
| INFRAOS  | All BROKER routes + `/api/tenants/*`, `/api/feed-providers/*`, `/api/lps/*`, `/api/actions`, `/api/incidents/*`, `/api/audit-logs`, `/api/activity`, `/api/config/*` |

## D5. Twelve-only PROD Law

- `POST /api/feed-providers` rejects any `kind !== "TWELVE"` when `process.env.NODE_ENV === "production"`.
- `PATCH /api/feed-providers/[id]` rejects any state mutation that would leave a tenant without a Twelve binding in PROD.
- `DELETE /api/tenants/[id]/feed-bindings/[providerId]` rejects removal of the **last** Twelve binding in PROD with explicit error message.
- All feed-provider `connection-test` endpoints exercise a real Twelve probe; results are persisted to provider state.

## D6. No Seed / No Mock

- Launch-grade reset (`LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT_2026-04-25`) zeroed all sample data.
- No file under `aeronex-api/prisma/` references `faker`, `seed`, or sample fixtures except documented test scaffolding (none active).
- All endpoints return `[]` or `{ items: [] }` on empty collections — UI responsibility to render empty-state cards.

## D7. Build & Runtime

- `npx next build` (aeronex-api) — Compiled successfully; 90+ routes registered; no warnings of type-error or unhandled.
- PM2 fork mode, all four apps online.
- `GET /api/health` → 200.
- Unauth probes on the new endpoints → 403.

## Verdict for API & Backend

**OPERATIONAL.** Endpoint surface is comprehensive, tenant-scoped, audited, realm-guarded, and free of mock data. The only outstanding API surface items map to schema-deferred features (commission, externalId, agreement, margin events) covered in the final status report.
