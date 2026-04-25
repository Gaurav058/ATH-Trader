# SEEDED USER ROTATION AND DELETION REPORT
Date: 2026-04-24

## Tool
[aeronex-api/scripts/seeded-user-cleanup.ts](../aeronex-api/scripts/seeded-user-cleanup.ts)

## Action taken (DB mutations executed)

### A — 6 SEEDED users: force password reset + wipe shared TOTP

For every seeded account (shared dev TOTP `JBSWY3DPEHPK3PXP` and default `test123`):
- `mustChangePassword = true`
- `twoFactorEnabled = false`
- `twoFactorSecret = null`
- `twoFactorEnrolledAt = null`

| Email | Realm | Role | Tenant |
|---|---|---|---|
| admin@aeronex.io | INFRAOS | PROVIDER_ADMIN | — |
| support@aeronex.io | INFRAOS | SUPPORT | — |
| security@aeronex.io | INFRAOS | SECURITY | — |
| admin@halcyonfx.com | BROKER | BROKER_ADMIN | BRK-1001 |
| manager@halcyonfx.com | BROKER | BROKER_MANAGER | BRK-1001 |
| trader@example.com | CLIENT | TRADER | BRK-1001 |

Script output: `[rotate] Forced password reset + wiped TOTP on 6 seeded users.`

### B — 5 QA/test users: hard delete

| Email | Outcome |
|---|---|
| testuser_1776594155832@test.com | deleted |
| testuser_1776594202406@test.com | deleted |
| testuser_1776594250668@test.com | deleted |
| qa.20260419195629@example.com | deleted |
| qa-test-88461@example.com | deleted |

Script output: `[qa-del] deleted ...` for each row.

### C — 2 ambiguous QA users: forced-reset (do not delete without owner confirmation)

| Email | Outcome |
|---|---|
| jhon@example.com | mustChangePassword=true, TOTP wiped |
| raj@gmail.com | mustChangePassword=true, TOTP wiped |

Owners must be contacted out-of-band; if unclaimed within pilot window, delete via the same script with `QA_EMAILS_TO_DELETE`.

## Post-action user roster (snapshot)

All 8 remaining users have `twoFactorEnabled = false`, `twoFactorSecret = null`, `mustChangePassword = true`. On next login each user is forced into password change → fresh TOTP enrolment via the existing `/api/me/totp` path. The legacy shared secret `JBSWY3DPEHPK3PXP` is no longer attached to any user.

## Follow-up operator runbook (out-of-band)

1. Send each human owner a one-time password-reset link via a channel other than the app.
2. On first login, user resets password → is required to re-enrol TOTP with a freshly generated secret.
3. After enrolment, verify `twoFactorEnrolledAt > 2026-04-24` and `twoFactorSecret IS NOT NULL` in the user row.
4. Before the public-prod cutover, delete `trader@example.com` or migrate it to a non-`example.com` email owned by a real human (it is currently referenced by the automated validation probe and holds open position `T-20260423-259215` — settle positions first).

## Classification
- Seeded shared-TOTP users: **NEUTRALISED** (force-reset applied)
- QA/test rows: **PURGED** (5 deleted, 2 force-reset pending owner confirm)
- Post-rotation verification: **deferred to operator first-login flow** (code path already exists)
- `trader@example.com` demo migration: **OPEN** (tracked as pilot condition)
