# AeroNex API — Comprehensive Security Audit Report

**Scope**: `aeronex-api/src/` — every route handler, middleware, and security library  
**Files reviewed**: 65+ route.ts files, 16 library modules, Prisma schema, seed data  
**Date**: June 2025

---

## Executive Summary

The AeroNex API demonstrates a **solid security baseline** — RBAC on every route, tenant isolation on data queries, Zod validation on most mutations, TOTP 2FA, step-up tokens, AML monitoring, and auditing. However, **36 issues** were identified across 12 audit dimensions, including **5 critical**, **12 high**, and **19 medium/low** findings.

---

## 1. Authentication & Authorization

### ✅ Strengths

- Every route calls `authorize()` from `lib/rbac.ts`, which enforces NextAuth JWT session
- Three-realm RBAC (INFRAOS / BROKER / CLIENT) with per-route role arrays
- Demo-mode bypass was explicitly removed (documented comment in `lib/rbac.ts` line 27–34)

### ⚠️ Findings

| #    | Severity | File                                                                              | Line | Issue                                                                                                                                                               |
| ---- | -------- | --------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-01 | LOW      | [symbols/route.ts](aeronex-api/src/app/api/symbols/route.ts#L8)                   | 8    | `authorize(req)` with **no guard** — any authenticated user in any realm/role can list all symbols. May be intentional for market data, but breaks least-privilege. |
| F-02 | LOW      | [symbols/[code]/route.ts](aeronex-api/src/app/api/symbols/%5Bcode%5D/route.ts#L9) | 9    | Same no-guard `authorize(req)` for single-symbol GET.                                                                                                               |
| F-03 | LOW      | [notices/route.ts](aeronex-api/src/app/api/notices/route.ts#L9)                   | 9    | Uses raw string `"TRADER"` instead of `CLIENT_TRADER` constant for role check — inconsistent with every other route.                                                |

---

## 2. Account / Tenant Isolation

### ✅ Strengths

- CLIENT queries scoped by `email → client → accounts` chain
- BROKER PATCH/GET on users checks `user.tenantId !== ctx.tenantId`
- Ticket ACCOUNT_OPEN approval validates `client.tenantId !== prev.tenantId` before account creation
- admin/cleanup restricted to INFRAOS + CONFIRM_CLEANUP token + retention policy

### ⚠️ Findings

| #    | Severity | File                                                         | Line  | Issue                                                                                                                                                                                                                                   |
| ---- | -------- | ------------------------------------------------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-04 | MEDIUM   | [audit/route.ts](aeronex-api/src/app/api/audit/route.ts#L14) | 14–17 | INFRAOS pins tenant scope via raw `X-Tenant-Id` header — value not validated against existing tenants. Malformed ID returns empty results (no data leak), but could mask misconfiguration. Same pattern in `invoices/route.ts` line 17. |

---

## 3. Input Validation

### ✅ Strengths

- Zod schemas on the vast majority of POST/PATCH routes
- File uploads validate type whitelist and 10MB size cap
- Bulk operations capped at 500 IDs
- Password min 8 chars enforced everywhere

### ⚠️ Findings

| #    | Severity | File                                                                                       | Line                    | Issue                                                                                                                                                                                                               |
| ---- | -------- | ------------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-05 | HIGH     | [account-groups/route.ts](aeronex-api/src/app/api/account-groups/route.ts#L17)             | 17–20                   | **No Zod validation** on POST body — raw destructured `body as { name?; description?; policy?; ... }`. Only `name` is null-checked. `policy`, `maxLeverage`, `restriction` accepted without type/length validation. |
| F-06 | MEDIUM   | [risk/recompute/route.ts](aeronex-api/src/app/api/risk/recompute/route.ts#L23)             | 23–24                   | No Zod validation — `body.tenantId` and `body.autoLiquidate` extracted from raw JSON with only `typeof` guard.                                                                                                      |
| F-07 | MEDIUM   | [config/email-templates/route.ts](aeronex-api/src/app/api/config/email-templates/route.ts) | POST                    | `bodyHtml` accepts arbitrary HTML with no length limit on the Zod schema (only `.min(1)`). If rendered unsanitized on client, this is a **stored XSS vector**.                                                      |
| F-08 | LOW      | [config/branding/route.ts](aeronex-api/src/app/api/config/branding/route.ts)               | POST                    | `cssVariables` accepts up to 5000 chars of arbitrary CSS — potential CSS injection if rendered without sandboxing. `logoUrl`/`faviconUrl` accept 50KB data URIs.                                                    |
| F-09 | LOW      | [config/email-templates/route.ts](aeronex-api/src/app/api/config/email-templates/route.ts) | `substituteVariables()` | Template variable substitution uses `new RegExp({{key}})` — if a variable key contains regex metacharacters, it could cause ReDoS or unexpected substitution.                                                       |

---

## 4. Error Handling

### ✅ Strengths

- Consistent `json400` / `json401` / `json403` / `json404` helpers
- `.catch(() => ({}))` on all `req.json()` calls prevents crash on malformed JSON
- Auth returns `null` on failure — no stack trace leakage in auth flow

### ⚠️ Findings

| #    | Severity | File            | Line | Issue                                                                                                                                                                                                                             |
| ---- | -------- | --------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-10 | MEDIUM   | All route files | —    | **No try/catch wrapper** around route handlers. An unhandled Prisma/runtime exception produces a Next.js 500 error page which may leak stack traces in development mode. Consider a global error boundary or per-route try/catch. |

---

## 5. CSRF Protection

### ⚠️ Findings

| #    | Severity     | File                                                               | Line       | Issue                                                                                                                                                                                                                                                                                  |
| ---- | ------------ | ------------------------------------------------------------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-11 | **CRITICAL** | [middleware.ts](aeronex-api/src/middleware.ts)                     | CSRF block | CSRF validation **only checks header presence** (any string ≥10 chars passes). The proper double-submit cookie comparison code in `lib/csrf.ts` (using `crypto.timingSafeEqual`) is **never called by middleware**. An attacker can bypass CSRF by sending `X-CSRF-Token: aaaaaaaaaa`. |
| F-12 | HIGH         | [middleware.ts](aeronex-api/src/middleware.ts)                     | CSRF block | In development mode (`NODE_ENV !== "production"`), CSRF enforcement is skipped entirely with just a `console.warn`.                                                                                                                                                                    |
| F-13 | LOW          | [csrf-token/route.ts](aeronex-api/src/app/api/csrf-token/route.ts) | 1–14       | Endpoint is unauthenticated — returns CSRF token from cookie. Standard for SPA, but ensure the `csrf-token` cookie has `SameSite=Lax` or `Strict` set.                                                                                                                                 |

---

## 6. Rate Limiting

### ✅ Strengths

- Middleware-level tiers: auth 10/15min, register 5/hr, reset-password 5/hr, cleanup 3/hr, global 200/min
- Per-entity rate limit for client password reset (3/hr per clientId)

### ⚠️ Findings

| #    | Severity     | File                                                   | Line | Issue                                                                                                                                                                                                                                                             |
| ---- | ------------ | ------------------------------------------------------ | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-14 | **CRITICAL** | [lib/rate-limit.ts](aeronex-api/src/lib/rate-limit.ts) | All  | **In-memory rate limiting** — all limiters use `Map<string, ...>`. In multi-instance deployments (PM2 cluster, K8s, etc.), each process has independent counters. Effective rate limit becomes `N × limit` where N = instance count. Use Redis or a shared store. |
| F-15 | MEDIUM       | —                                                      | —    | No rate limiting on expensive operations: `POST /api/risk/recompute` (triggers margin scan), `POST /api/invoices` (invoice generation cycle), `POST /api/ai/intent` (regex compute).                                                                              |

---

## 7. Secrets & Credentials

### ✅ Strengths

- `env-guard.ts` validates SMTP_ENCRYPTION_KEY, PSP_ENCRYPTION_KEY, NEXTAUTH_SECRET, DATABASE_URL at startup
- SMTP passwords and PSP API keys encrypted at rest (AES-256-CBC)
- SMTP GET masks password; PSP GET masks apiKey
- AUTH_SECRET rejects weak/short values in production

### ⚠️ Findings

| #    | Severity     | File                                                                 | Line            | Issue                                                                                                                                                                                                                                                                           |
| ---- | ------------ | -------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-16 | **CRITICAL** | [lib/step-up.ts](aeronex-api/src/lib/step-up.ts#L14)                 | 14              | **Hardcoded fallback secret**: `"dev-secret-change-me"` used for HMAC signing of step-up tokens if neither `AUTH_SECRET` nor `NEXTAUTH_SECRET` is set. Step-up tokens protect KYC approval and withdrawal approval. An attacker who knows this secret can forge step-up tokens. |
| F-17 | MEDIUM       | [config/smtp/route.ts](aeronex-api/src/app/api/config/smtp/route.ts) | encrypt/decrypt | AES key derived via `crypto.createHash("sha256").update(key).digest()` — **no salt, no iterations**. This is not a proper KDF. Should use PBKDF2/scrypt/Argon2. Same issue in `config/psp/route.ts`.                                                                            |
| F-18 | LOW          | [prisma/seed.ts](aeronex-api/prisma/seed.ts)                         | —               | Shared TOTP secret `JBSWY3DPEHPK3PXP` and password `aeronex123` across all seed users. Safe if seeds never run in production; dangerous if they do.                                                                                                                             |

---

## 8. Authentication Flow

### ✅ Strengths

- NextAuth v5 JWT with 8h maxAge
- Supports email and Client ID (CL-XXXX) login
- TOTP 2FA with step-up tokens for sensitive ops
- All login outcomes recorded (SUCCESS, BAD_PASSWORD, TOTP_REQUIRED, TOTP_FAILED, REALM_MISMATCH, UNKNOWN_USER)
- bcrypt cost factor 10

### ⚠️ Findings

| #    | Severity | File                                                 | Line  | Issue                                                                                                                                                                                              |
| ---- | -------- | ---------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-19 | HIGH     | [lib/auth.ts](aeronex-api/src/lib/auth.ts)           | —     | `DISABLE_2FA_FOR_LOCAL_TESTING=1` env var **completely disables TOTP 2FA** for all users. If accidentally set in production, all 2FA is bypassed. `env-guard.ts` does NOT check for this variable. |
| F-20 | HIGH     | [lib/step-up.ts](aeronex-api/src/lib/step-up.ts#L32) | 32–33 | `STEP_UP_REQUIRED=false` or `=0` globally disables step-up 2FA for sensitive operations (KYC APPROVED, withdrawal APPROVED). This is a kill-switch with no audit trail when activated.             |

---

## 9. Sign-In / User Enumeration

### ✅ Strengths

- `auth.ts` returns `null` for all failure modes — no differential error messages

### ⚠️ Findings

| #    | Severity | File                                                                         | Line | Issue                                                                                                                                                  |
| ---- | -------- | ---------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-21 | HIGH     | [auth/register/route.ts](aeronex-api/src/app/api/auth/register/route.ts#L31) | ~31  | Returns `"An account with this email already exists"` with HTTP 409. Allows **email enumeration** — an attacker can probe which emails are registered. |
| F-22 | LOW      | [users/route.ts](aeronex-api/src/app/api/users/route.ts#L89)                 | ~89  | Same email enumeration: `"A user with this email already exists"`. Lower risk — only accessible to INFRAOS_WRITE / BROKER_ADMIN.                       |

---

## 10. Registration

### ✅ Strengths

- Requires `agreeTerms: true` with `termsAcceptedAt` timestamp
- bcrypt hash, Prisma transaction for atomicity
- Rate limited: 5/hr per IP

### ⚠️ Findings

| #    | Severity | File                                                                     | Line | Issue                                                                                                                                             |
| ---- | -------- | ------------------------------------------------------------------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-23 | MEDIUM   | [auth/register/route.ts](aeronex-api/src/app/api/auth/register/route.ts) | —    | **No CAPTCHA / bot protection**. Rate limit is 5/hr/IP, but distributed attacks from multiple IPs bypass this.                                    |
| F-24 | MEDIUM   | [auth/register/route.ts](aeronex-api/src/app/api/auth/register/route.ts) | —    | **No email verification**. User can log in immediately with an unverified email address. Account is fully active without proving email ownership. |

---

## 11. Session Management

### ✅ Strengths

- JWT-based sessions with 8h expiry
- Session tokens masked to 8-char prefix in `me/sessions` GET
- Own-session revocation with ownership check
- Login events tracked with IP, user-agent, geoHint

### ⚠️ Findings

| #    | Severity | File                                                                               | Line | Issue                                                                                                                                                                                                |
| ---- | -------- | ---------------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-25 | HIGH     | [me/change-password/route.ts](aeronex-api/src/app/api/me/change-password/route.ts) | —    | **Password change does NOT invalidate existing sessions**. After a password change (even due to compromise), old JWT sessions remain valid for up to 8 hours.                                        |
| F-26 | MEDIUM   | —                                                                                  | —    | **JWT tokens are not server-side revocable**. `me/sessions/[id]` DELETE removes the DB Session record but the JWT itself continues to work until expiry. No JWT blocklist/denylist mechanism exists. |
| F-27 | LOW      | —                                                                                  | —    | No concurrent session limits. Users can maintain unlimited active sessions.                                                                                                                          |

---

## 12. Debug / Test Endpoints

### ✅ Strengths

- Demo mode bypass removed from rbac.ts
- admin/cleanup requires `CONFIRM_CLEANUP` token + retention policy enforcement
- health endpoint returns only `{ ok, ts }` — no sensitive data

### ⚠️ Findings

| #    | Severity | File                                                               | Line | Issue                                                                                                                                  |
| ---- | -------- | ------------------------------------------------------------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------- |
| F-28 | LOW      | [health/route.ts](aeronex-api/src/app/api/health/route.ts)         | 1–8  | **Unauthenticated** — no `authorize()` call. Standard for health checks, but reveals DB connectivity state to unauthenticated callers. |
| F-29 | LOW      | [csrf-token/route.ts](aeronex-api/src/app/api/csrf-token/route.ts) | 1–14 | **Unauthenticated** — returns CSRF cookie value. Necessary for SPA, but should ensure cookie has proper `SameSite` attribute.          |

---

## Additional Findings

| #    | Severity     | File                                                                                                     | Line              | Issue                                                                                                                                                                                                                                                                                                                               |
| ---- | ------------ | -------------------------------------------------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-30 | HIGH         | [uploads/route.ts](aeronex-api/src/app/api/uploads/route.ts)                                             | 49–55             | File uploads written directly to disk via `fs.writeFileSync`. **No antivirus/malware scanning** of uploaded content. File extension validated against allowlist (good), but content type is trusted from the client `file.type` header — not verified via magic bytes.                                                              |
| F-31 | MEDIUM       | [uploads/route.ts](aeronex-api/src/app/api/uploads/route.ts)                                             | —                 | Upload directory must be configured to NOT execute uploaded files (e.g., no PHP/Node execution). In production, should use S3/R2 with presigned URLs instead of local disk.                                                                                                                                                         |
| F-32 | MEDIUM       | [tickets/route.ts](aeronex-api/src/app/api/tickets/route.ts)                                             | `hasNewColumns()` | Uses `prisma.$queryRawUnsafe()` for schema introspection. While the query is a static string (`SELECT "subject" FROM "SupportTicket" LIMIT 0`), the method name triggers security scanner alerts. Same in `tickets/[id]/route.ts`.                                                                                                  |
| F-33 | MEDIUM       | [tickets/route.ts](aeronex-api/src/app/api/tickets/route.ts)                                             | POST fallback     | Ticket POST encodes extended data as JSON inside the `severity` field when new DB columns don't exist. This bypasses schema constraints and makes the severity field unreliable for filtering.                                                                                                                                      |
| F-34 | LOW          | [clients/[id]/reset-password/route.ts](aeronex-api/src/app/api/clients/%5Bid%5D/reset-password/route.ts) | —                 | Returns the generated temporary password in the HTTP response body. While this is intentional (broker sees it to communicate to client), it means the cleartext password traverses the network and appears in server logs/response caches.                                                                                          |
| F-35 | **CRITICAL** | [middleware.ts](aeronex-api/src/middleware.ts) + [lib/rate-limit.ts](aeronex-api/src/lib/rate-limit.ts)  | —                 | Rate limiter uses client IP from request. Behind a reverse proxy (Caddy, as indicated by Caddyfile), ensure `X-Forwarded-For` / `X-Real-IP` is properly trusted. If the proxy doesn't set these headers, all requests may share the same IP, making rate limiting ineffective OR an attacker can spoof the header to bypass limits. |
| F-36 | MEDIUM       | [me/2fa/verify-step-up/route.ts](aeronex-api/src/app/api/me/2fa/verify-step-up/route.ts#L26)             | ~26               | Step-up token uses same hardcoded fallback secret as `lib/step-up.ts`. Duplicated concern — covered in F-16.                                                                                                                                                                                                                        |

---

## Priority Remediation Plan

### 🔴 Critical (Fix Immediately)

1. **F-11**: Wire up `lib/csrf.ts` double-submit comparison in middleware instead of header-presence check
2. **F-14**: Replace in-memory rate limiting with Redis-backed store (or at minimum, add header warning)
3. **F-16**: Remove `"dev-secret-change-me"` fallback from `step-up.ts`. Make `AUTH_SECRET` mandatory (env-guard.ts already validates it, but step-up.ts has its own fallback)
4. **F-35**: Validate `X-Forwarded-For` trust in middleware rate limiter when behind Caddy proxy

### 🟠 High (Fix Before Production)

5. **F-19**: Add `DISABLE_2FA_FOR_LOCAL_TESTING` to env-guard.ts blocklist for production
6. **F-20**: Add `STEP_UP_REQUIRED` to env-guard.ts — block `false`/`0` values in production
7. **F-21**: Change registration duplicate-email response to generic `"Registration failed"` to prevent enumeration
8. **F-25**: Invalidate all user sessions on password change (delete Session records + add JWT to denylist or force re-auth)
9. **F-05**: Add Zod validation to `account-groups/route.ts` POST
10. **F-30**: Validate upload content type via magic bytes, not just `file.type` header
11. **F-12**: Remove dev-mode CSRF bypass or add explicit check for `NODE_ENV=production`

### 🟡 Medium (Fix Soon)

12. **F-23/F-24**: Add CAPTCHA to registration + implement email verification flow
13. **F-17**: Use proper KDF (PBKDF2/scrypt) for SMTP/PSP encryption key derivation
14. **F-07**: Sanitize HTML in email template `bodyHtml` before storage
15. **F-10**: Add global error boundary to prevent stack trace leakage
16. **F-15**: Add rate limiting to expensive endpoints (risk/recompute, invoices POST)
17. **F-26**: Implement JWT denylist (e.g., Redis set of revoked `jti` values)

---

## Architecture Notes (Not Bugs)

- **Health endpoint unauthenticated** (F-28): Standard practice for load balancer probes. Acceptable as-is.
- **CSRF token endpoint unauthenticated** (F-29): Required for SPA bootstrap. Acceptable if cookie has `SameSite=Lax`.
- **Symbols accessible to all authed users** (F-01/F-02): Likely intentional for market data feeds.
- **INFRAOS X-Tenant-Id header unvalidated** (F-04): Low risk — just produces empty results for invalid IDs.

---

_End of audit. 65+ route files, 16 library modules, 1 middleware, 1 Prisma schema reviewed._
