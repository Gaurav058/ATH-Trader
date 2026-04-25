# LOCAL_AUTH_RESET_MATRIX
Scope: localhost / dev only. Date: 2026-04-24.

## Users discovered (Phase 1)
Source: `aeronex-api/scripts/list-all-users.ts` against local Prisma DB.

| Email | Realm | Role | tenantId | mustChangePassword (pre) | 2FA (pre) | Active/Locked |
|---|---|---|---|---|---|---|
| admin@aeronex.io | INFRAOS | PROVIDER_ADMIN | (null) | true | false | active |
| security@aeronex.io | INFRAOS | SECURITY | (null) | true | false | active |
| support@aeronex.io | INFRAOS | SUPPORT | (null) | true | false | active |
| admin@halcyonfx.com | BROKER | BROKER_ADMIN | BRK-1001 | true | false | active |
| manager@halcyonfx.com | BROKER | BROKER_MANAGER | BRK-1001 | true | false | active |
| trader@example.com | CLIENT | TRADER | BRK-1001 | true | false | active |
| jhon@example.com | CLIENT | TRADER | BRK-1001 | true | false | active |
| raj@gmail.com | CLIENT | TRADER | BRK-1001 | true | false | active |

Notes:
- The `User` model in `prisma/schema.prisma` has no `status` / `locked` column; the system treats every row as active. Lockout is tracked via `loginEvents` and not surfaced on the user record, so "active" is inferred.
- All users arrived from seeding or signup with `mustChangePassword=true` already — the reset preserves this.
- INFRAOS users have `tenantId=null` by design (platform realm, no tenant).

## Realm totals
- INFRAOS: 3
- BROKER: 2
- CLIENT: 3
- **Total: 8 local test users**
