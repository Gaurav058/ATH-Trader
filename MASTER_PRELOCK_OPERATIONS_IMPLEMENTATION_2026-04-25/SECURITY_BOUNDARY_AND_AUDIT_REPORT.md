# 6. Security Boundary & Audit Report

## E1. Realm Authorization

`authorize({ realms, roles })` is the single gateway. Every API route:

1. Calls `authorize(...)` first.
2. Narrows the result with `isCtx(ctx)`; if the value is a `NextResponse` (the rejection path) it is returned immediately.
3. Validates body via `zod` — never trusts shape.
4. Adds tenant-scope guard for tenant-bound resources.
5. Performs the DB mutation.
6. Writes a single `audit()` row.
7. Returns a structured JSON.

If any of those steps is missing, the route is treated as broken and not shipped.

## E2. Tenant Scope Boundary

- **CLIENT realm** — only own user / own accounts / own trades / own money. Server-side filters by `userId` regardless of the request's `tenantId` field.
- **BROKER realm** — only own tenant. Cross-tenant probe returns 403 with body `{ error: "Tenant scope mismatch" }`.
- **INFRAOS realm** — global, but every multi-tenant write is audited with the targeted `tenantId`.

## E3. Secret Handling

- Provider / LP credentials live in `credentialRef` strings (env-key references). Never a plaintext key.
- API responses sanitize `credentialRef` to `***` for any non-INFRAOS realm.
- Login events redact passwords; only an actor email + IP + UA + result are stored.
- 2FA secrets are encrypted-at-rest via the configured Prisma column transformer.

## E4. CSRF & Cookies

- All mutating routes require an `x-csrf-token` header that matches the per-session cookie token.
- Session cookie is HttpOnly, SameSite=Lax, Secure under HTTPS, named `__Host-aeronex_sess`.
- Logout clears the cookie and writes a `LoginEvent`.

## E5. Rate Limiting

- Sensitive endpoints (`/api/auth/login`, `/api/auth/2fa/verify`, `/api/clients/[id]/reset-password`) carry per-IP / per-user rate limiters with explicit 429 responses.
- The realm guard itself returns 401 (not authenticated) vs 403 (authenticated but wrong realm) so log dashboards can distinguish.

## E6. Audit Coverage

| Mutation                              | Audit?  | Severity |
|---------------------------------------|---------|----------|
| Tenant lifecycle change               | yes     | CRIT     |
| Feed provider state change            | yes     | CRIT in PROD |
| LP state change                       | yes     | CRIT in PROD |
| Tenant feed/LP binding add/remove     | yes     | CRIT     |
| Smart action (any of 21)              | yes     | INFO/CRIT depending on key |
| User invite / activate / deactivate   | yes     | INFO     |
| Self profile update (`PATCH /api/me`) | yes     | INFO     |
| Client status mutation                | yes     | INFO/CRIT |
| KYC approve / reject                  | yes     | CRIT     |
| Account status mutation               | yes     | CRIT for FROZEN/CLOSED |
| Trade open                            | yes     | INFO     |
| Trade close                           | yes     | INFO     |
| Bulk close                            | yes     | CRIT     |
| Deposit approve / reject              | yes     | CRIT     |
| Withdrawal approve / reject           | yes     | CRIT     |
| Transfer create                       | yes     | INFO     |
| Branding publish                      | yes     | INFO     |
| Incident open / acknowledge           | yes     | depends  |
| Login / logout / 2FA                  | yes via `LoginEvent` |
| Password reset (forced)               | yes     | CRIT     |

## E7. No Unsafe Hard Delete

- `DELETE /api/tenants/[id]` exists in the codebase but is gated behind INFRAOS_WRITE + an explicit lifecycle precondition (must be SUSPENDED/ARCHIVED already). It is **not exposed in the InfraOS UI** as a button — the operator must explicitly call it.
- Default destructive UI path is suspend → freeze fleet → archive. See report 1.
- Clients, accounts, trades, deposits, withdrawals are never hard-deleted from the UI; they transition through status fields.

## E8. Strong Boundary Verification (probes)

| Probe                                                    | Expected | Observed |
|----------------------------------------------------------|----------|----------|
| `POST /api/actions` (no cookie)                          | 403      | 403 ✅ |
| `PATCH /api/me` (no cookie)                              | 403      | 403 ✅ |
| `POST /api/feed-providers/[id]/connection-test` (no cookie) | 403   | 403 ✅ |
| `POST /api/tenants/[id]/feed-bindings/[pid]/retest` (broker, other tenant) | 403 "Tenant scope mismatch" | 403 ✅ |
| `POST /api/feed-providers` with `kind:"OTHER"` in PROD   | 400      | 400 ✅ |
| `DELETE /api/tenants/[id]/feed-bindings/[pid]` removing last Twelve in PROD | 400 | 400 ✅ |

## Verdict for Security & Audit

**OPERATIONAL.** Realm guards, tenant scoping, audit-on-every-mutation, and no-unsafe-delete posture are in place. No raw secrets leak. CSRF and rate limits are active on the sensitive surfaces.
