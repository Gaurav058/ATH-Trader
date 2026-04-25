# FINAL_LOCAL_AUTH_STATUS
Scope: localhost / dev only. Date: 2026-04-24.

## Final localhost auth status: **PASS**

### Users discovered
8 local test users across 3 realms.
- INFRAOS: 3 (admin, security, support)
- BROKER: 2 (admin, manager)
- CLIENT: 3 (trader, jhon, raj)

### Users reset
**8 / 8** — bcrypt(10) hashes, `mustChangePassword=true` set/preserved, `twoFactorEnabled=false` (localhost bypass governs runtime). See [LOCAL_AUTH_RESET_EXECUTION_REPORT.md](LOCAL_AUTH_RESET_EXECUTION_REPORT.md).

### Final temporary credentials (localhost only)
| Realm | Email | Password |
|---|---|---|
| CLIENT | `trader@example.com` | `ChangeMe-Trader-99!` |
| CLIENT | `jhon@example.com` | `ChangeMe-Jhon-99!` |
| CLIENT | `raj@gmail.com` | `ChangeMe-Raj-99!` |
| BROKER | `admin@halcyonfx.com` | `ChangeMe-BrokerAdmin-99!` |
| BROKER | `manager@halcyonfx.com` | `ChangeMe-BrokerMgr-99!` |
| INFRAOS | `admin@aeronex.io` | `ChangeMe-InfraAdmin-99!` |
| INFRAOS | `security@aeronex.io` | `ChangeMe-Security-99!` |
| INFRAOS | `support@aeronex.io` | `ChangeMe-Support-99!` |

All accounts force a password change on first login.

### Retest results
- Login/session: **6/6** probed users pass 302→200 without TOTP (1 CLIENT + 2 BROKER + 3 INFRAOS).
- Realm / role / tenantId in session tokens: **all correct**.
- `mustChangePassword`: **true for every account**.
- Cross-realm denial: CLIENT and BROKER both receive 403 "Realm not permitted" on `/api/feed-providers`, `/api/services`, `/api/tenants/.../feed-bindings`. INFRAOS gets 200.
- Tenant scoping: CLIENT `/api/trades` returns only BRK-1001 rows.

### Safety rails
- `DISABLE_2FA_FOR_LOCAL_TESTING=1` honoured only on localhost auth URL.
- Non-localhost production simulation: env-guard FATAL (exitCode 1). 5/5 negative tests pass.
- No production/public host credentials touched.
- No schema, guard, or env changes required.

### Failures
**None.**

### Status
```
FINAL LOCALHOST AUTH STATUS: PASS
```

### Report index
1. [LOCAL_AUTH_RESET_MATRIX.md](LOCAL_AUTH_RESET_MATRIX.md)
2. [LOCAL_AUTH_RESET_EXECUTION_REPORT.md](LOCAL_AUTH_RESET_EXECUTION_REPORT.md)
3. [LOCAL_AUTH_RETEST_RESULTS.md](LOCAL_AUTH_RETEST_RESULTS.md)
4. [REALM_AND_TENANT_AUTH_BOUNDARY_REPORT.md](REALM_AND_TENANT_AUTH_BOUNDARY_REPORT.md)
5. FINAL_LOCAL_AUTH_STATUS.md (this file)
