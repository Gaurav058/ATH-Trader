# POST_FIX_RETEST_REPORT
Date: 2026-04-24.

## 1. All 6 realm logins — live HTTP retest (`scripts/local-auth-retest.mjs`)

| # | Realm | Email | Login | Session | Realm | Role | tenantId |
|--:|---|---|--:|--:|---|---|---|
| 1 | CLIENT  | trader@example.com     | **302** | **200** | CLIENT  | TRADER          | BRK-1001 |
| 2 | BROKER  | admin@halcyonfx.com    | **302** | **200** | BROKER  | BROKER_ADMIN    | BRK-1001 |
| 3 | BROKER  | manager@halcyonfx.com  | **302** | **200** | BROKER  | BROKER_MANAGER  | BRK-1001 |
| 4 | INFRAOS | admin@aeronex.io       | **302** | **200** | INFRAOS | PROVIDER_ADMIN  | (null)   |
| 5 | INFRAOS | security@aeronex.io    | **302** | **200** | INFRAOS | SECURITY        | (null)   |
| 6 | INFRAOS | support@aeronex.io     | **302** | **200** | INFRAOS | SUPPORT         | (null)   |

All sessions have `mustChangePassword=true` (passwords were re-reset to the controlled `ChangeMe-…-99!` set before this retest).

## 2. Realm boundaries

### CLIENT session
| Path | Expected | Actual |
|---|---|---|
| `/api/quotes?symbols=EURUSD,XAUUSD` | 200 | **200** |
| `/api/trades` | 200 (tenant-scoped) | **200** `[{"id":"T-20260423-259215","tenantId":"BRK-1001",…}]` |
| `/api/feed-providers` | 403 | **403** `Realm not permitted` |
| `/api/services` | 403 | **403** `Realm not permitted` |
| `/api/tenants/BRK-1001/feed-bindings` | 403 | **403** `Realm not permitted` |

### BROKER session (admin)
| Path | Expected | Actual |
|---|---|---|
| `/api/feed-providers` | 403 | **403** |
| `/api/services` | 403 | **403** |
| `/api/tenants/BRK-1001/feed-bindings` | 403 | **403** |

### INFRAOS session (admin)
| Path | Expected | Actual |
|---|---|---|
| `/api/feed-providers` | 200 | **200** (5 providers, FP-TD1 twelve-data PROD default) |
| `/api/services` | 200 | **200** (Core API, Auth Gateway, …) |
| `/api/tenants/BRK-1001/feed-bindings` | 200 | **200** `FP-TD1 PROD isDefault:true` |

## 3. Cross-portal stale-cookie behaviour (the thing that was broken)

Before the fix:
```
Step 1: login CLIENT on :4101 → authjs.session-token set (host-only, port-agnostic)
Step 2: GET /api/me on :4100 (Broker portal) with same jar
  → 200 returning CLIENT user
  → Broker RealmGuard freezes on "Wrong portal" panel
```

After the fix (Broker/Infra/Client rebuilt + PM2 reloaded):
- Broker loads → `RealmGuard` sees `status="wrong-realm"` → `useEffect` calls `signOut()` immediately → cookie cleared → state flips to `"anon"` → same effect redirects to `/login?next=/` → user logs in as Broker admin and proceeds normally.
- No manual click required.
- No wrong-realm UI ever permanently holds the user.

## 4. Localhost-only 2FA bypass
- `/api/auth/callback/credentials` still succeeds without a TOTP code for all users: **6/6 logins 302**.
- Bypass condition in `auth.ts` still requires localhost auth host: verified unchanged.

## 5. Production safety rail (negative test)
`aeronex-api/scripts/twelve-only-negative-test.ts` re-run:
```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```
**5/5 PASS.** Public/non-localhost hosts still refuse the `DISABLE_2FA_FOR_LOCAL_TESTING=1` flag.

## 6. PM2 runtime
```
aeronex-api      online  ↺ 1   (unchanged)
aeronex-broker   online  ↺ 2   (reloaded)
aeronex-client   online  ↺ 2   (reloaded)
aeronex-infraos  online  ↺ 2   (reloaded)
```
No startup errors. No `.next` build issues. No ENOENT warnings.

## Failures
**None.**
