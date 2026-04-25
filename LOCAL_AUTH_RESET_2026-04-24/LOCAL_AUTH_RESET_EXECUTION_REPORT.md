# LOCAL_AUTH_RESET_EXECUTION_REPORT
Scope: localhost / dev only. Date: 2026-04-24.

## Execution
Script: [aeronex-api/scripts/reset-local-test-users.ts](../aeronex-api/scripts/reset-local-test-users.ts)

Actions per user:
- `passwordHash = bcrypt.hash(tempPassword, 10)` (matches prod code path in [aeronex-api/src/app/api/users/route.ts](../aeronex-api/src/app/api/users/route.ts))
- `mustChangePassword = true`
- `twoFactorEnabled = false` (2FA re-enrolment intentionally wiped; localhost bypass still governs runtime)
- `twoFactorSecret = null`

## Temporary credentials issued
(Localhost only. Force-change-on-login is ON for every account.)

| Email | Realm | Role | tenantId | Temp password |
|---|---|---|---|---|
| trader@example.com | CLIENT | TRADER | BRK-1001 | `ChangeMe-Trader-99!` |
| jhon@example.com | CLIENT | TRADER | BRK-1001 | `ChangeMe-Jhon-99!` |
| raj@gmail.com | CLIENT | TRADER | BRK-1001 | `ChangeMe-Raj-99!` |
| admin@halcyonfx.com | BROKER | BROKER_ADMIN | BRK-1001 | `ChangeMe-BrokerAdmin-99!` |
| manager@halcyonfx.com | BROKER | BROKER_MANAGER | BRK-1001 | `ChangeMe-BrokerMgr-99!` |
| admin@aeronex.io | INFRAOS | PROVIDER_ADMIN | — | `ChangeMe-InfraAdmin-99!` |
| security@aeronex.io | INFRAOS | SECURITY | — | `ChangeMe-Security-99!` |
| support@aeronex.io | INFRAOS | SUPPORT | — | `ChangeMe-Support-99!` |

## Raw results
```json
[
  {"ok":true,"email":"trader@example.com","realm":"CLIENT","role":"TRADER","tenantId":"BRK-1001","mustChangePassword":true,"twoFactorEnabled":false},
  {"ok":true,"email":"jhon@example.com","realm":"CLIENT","role":"TRADER","tenantId":"BRK-1001","mustChangePassword":true,"twoFactorEnabled":false},
  {"ok":true,"email":"raj@gmail.com","realm":"CLIENT","role":"TRADER","tenantId":"BRK-1001","mustChangePassword":true,"twoFactorEnabled":false},
  {"ok":true,"email":"admin@halcyonfx.com","realm":"BROKER","role":"BROKER_ADMIN","tenantId":"BRK-1001","mustChangePassword":true,"twoFactorEnabled":false},
  {"ok":true,"email":"manager@halcyonfx.com","realm":"BROKER","role":"BROKER_MANAGER","tenantId":"BRK-1001","mustChangePassword":true,"twoFactorEnabled":false},
  {"ok":true,"email":"admin@aeronex.io","realm":"INFRAOS","role":"PROVIDER_ADMIN","tenantId":null,"mustChangePassword":true,"twoFactorEnabled":false},
  {"ok":true,"email":"security@aeronex.io","realm":"INFRAOS","role":"SECURITY","tenantId":null,"mustChangePassword":true,"twoFactorEnabled":false},
  {"ok":true,"email":"support@aeronex.io","realm":"INFRAOS","role":"SUPPORT","tenantId":null,"mustChangePassword":true,"twoFactorEnabled":false}
]
```
**8/8 OK. 0 failures.**

## Rules upheld
- Localhost scope only — no production/staging DB touched.
- `DISABLE_2FA_FOR_LOCAL_TESTING=1` in API `.env` (localhost auth URL) unchanged.
- Env-guard FATAL on non-localhost prod with that flag unchanged.
- Realm and tenant fields untouched.
- `mustChangePassword=true` set/kept on every reset row.
