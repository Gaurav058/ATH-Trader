# HISTORIC SEED USER CLEANUP LIST
Date: 2026-04-24

## Source
Database snapshot taken 2026-04-24 via `aeronex-api/scripts/list-users.ts`.
Authoritative User-id list + created-at timestamps retained for audit.

## Classification policy
- **SEEDED**: user was created by `prisma/seed.ts`. Shares the fixed TOTP secret `JBSWY3DPEHPK3PXP` and the default password `test123` unless already rotated.
- **QA/TEST**: user was created by automated QA or manual test flows (`testuser_*`, `qa.*`, `qa-test-*`, `jhon@example.com`, `raj@gmail.com`). Passwords unknown; no 2FA.
- **UNKNOWN**: created via the app UI with unique credentials — no cleanup needed.

## Worklist

| Classification | User ID | Email | Realm / Role | Tenant | Risk | Action |
|---|---|---|---|---|---|---|
| SEEDED | `cmo0l390c000h11k033kap6c5` | admin@aeronex.io | INFRAOS · PROVIDER_ADMIN | — | **HIGH** (privileged) | Rotate password, reset TOTP enrolment, notify human owner |
| SEEDED | `cmo0l390q000j11k0xwvw8606` | support@aeronex.io | INFRAOS · SUPPORT | — | MEDIUM | Rotate password, reset TOTP enrolment |
| SEEDED | `cmo0l390x000l11k041zjnqfl` | security@aeronex.io | INFRAOS · SECURITY | — | **HIGH** (privileged) | Rotate password, reset TOTP enrolment, notify human owner |
| SEEDED | `cmo0l3914000n11k0mu1f4yp7` | admin@halcyonfx.com | BROKER · BROKER_ADMIN | BRK-1001 | **HIGH** (privileged) | Rotate password, reset TOTP enrolment, notify human owner |
| SEEDED | `cmo0l391a000p11k0u8bavbfb` | manager@halcyonfx.com | BROKER · BROKER_MANAGER | BRK-1001 | MEDIUM | Rotate password, reset TOTP enrolment |
| SEEDED | `cmo0l391g000r11k08z3le2zm` | trader@example.com | CLIENT · TRADER | BRK-1001 | LOW (demo account) | Delete or rename; not for public prod |
| QA/TEST | `cmo5magx8000412i0iya8lsp1` | testuser_1776594155832@test.com | CLIENT · TRADER | BRK-1001 | LOW | **Delete** |
| QA/TEST | `cmo5mbgex00047ssyloqnr5aw` | testuser_1776594202406@test.com | CLIENT · TRADER | BRK-1001 | LOW | **Delete** |
| QA/TEST | `cmo5mchix0004ljd86a573mvj` | testuser_1776594250668@test.com | CLIENT · TRADER | BRK-1001 | LOW | **Delete** |
| QA/TEST | `cmo5xi7py0004hyl71sgwr1qg` | jhon@example.com | CLIENT · TRADER | BRK-1001 | LOW | **Delete or force password reset + require 2FA** |
| QA/TEST | `cmo5y7u12000iq6i7lujwwroh` | qa.20260419195629@example.com | CLIENT · TRADER | BRK-1001 | LOW | **Delete** |
| QA/TEST | `cmo6j4a82001511vy7ymcsq0g` | qa-test-88461@example.com | CLIENT · TRADER | BRK-1001 | LOW | **Delete** |
| QA/TEST | `cmo7nvj5v000icgqy3k7t7r60` | raj@gmail.com | CLIENT · TRADER | BRK-1001 | LOW | **Delete or force password reset + require 2FA** |

## Rotation runbook

For every row marked SEEDED (6 users):

1. **Force password reset**
   ```sql
   UPDATE "User" SET "mustChangePassword" = true WHERE "email" IN (
     'admin@aeronex.io','support@aeronex.io','security@aeronex.io',
     'admin@halcyonfx.com','manager@halcyonfx.com','trader@example.com'
   );
   ```
2. **Invalidate TOTP** (force re-enrolment so the shared dev secret is replaced):
   ```sql
   UPDATE "User" SET "twoFactorEnabled" = false, "twoFactorSecret" = NULL, "twoFactorEnrolledAt" = NULL
     WHERE "email" IN (...same list...);
   ```
3. **Notify human owner out-of-band** (not via the app) with a one-time reset link.
4. **On next login** the user is forced into password change → fresh TOTP enrolment.
5. Verify `/api/me/totp` path issues a new random secret (implementation already present).

## Deletion runbook (for QA/TEST rows, 7 users)

```sql
DELETE FROM "User" WHERE "email" IN (
  'testuser_1776594155832@test.com',
  'testuser_1776594202406@test.com',
  'testuser_1776594250668@test.com',
  'qa.20260419195629@example.com',
  'qa-test-88461@example.com',
  'jhon@example.com',     -- confirm owner first
  'raj@gmail.com'          -- confirm owner first
);
```

Note: if these users own trades, first settle/cancel open positions, then delete.

## Trader demo account (`trader@example.com`)

This is the sole CLIENT-realm account created by the seed. It is part of the validation probe (`scripts/audit-auth-probe.mjs`) and is the owner of the live open position `T-20260423-259215`. Before public-prod go-live, choose one of:

- **Migrate** to a non-`example.com` unique email + full credential rotation, OR
- **Delete** after all open trades are settled.

The automated validation probe should then be pointed at an explicit staging test user with a unique TOTP secret (read from a secret store), not the seeded literal.

## Verification after rotation

Re-run `aeronex-api/scripts/list-users.ts` and confirm:
- All remaining INFRAOS / BROKER users have `twoFactorEnrolledAt > (rotation date)`.
- No user has a `twoFactorSecret` equal to `JBSWY3DPEHPK3PXP` (requires a privileged DB check — do NOT expose via API).
- All QA/TEST emails are absent.
