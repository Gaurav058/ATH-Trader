# LOCAL_TEST_USER_RESET_CONFIRMATION
Date: 2026-04-25.

## Script run
`npx tsx aeronex-api/scripts/reset-local-test-users.ts`

All 8 target users updated. bcrypt(10) hashes reinstated for the documented seed passwords. `mustChangePassword=false` so the browser `/change-password` redirect no longer rewrites the seed hash. `twoFactorEnabled=false` so the localhost tester is not prompted for TOTP.

| email | realm | role | tenantId | mustChangePassword | twoFactorEnabled |
|---|---|---|---|---|---|
| trader@example.com | CLIENT | TRADER | BRK-1001 | false | false |
| jhon@example.com | CLIENT | TRADER | BRK-1001 | false | false |
| raj@gmail.com | CLIENT | TRADER | BRK-1001 | false | false |
| admin@halcyonfx.com | BROKER | BROKER_ADMIN | BRK-1001 | false | false |
| manager@halcyonfx.com | BROKER | BROKER_MANAGER | BRK-1001 | false | false |
| admin@aeronex.io | INFRAOS | PROVIDER_ADMIN | null | false | false |
| security@aeronex.io | INFRAOS | SECURITY | null | false | false |
| support@aeronex.io | INFRAOS | SUPPORT | null | false | false |

All entries `ok: true`.

## Verdict
**8/8 test users confirmed ready for localhost retest and browser login.**
