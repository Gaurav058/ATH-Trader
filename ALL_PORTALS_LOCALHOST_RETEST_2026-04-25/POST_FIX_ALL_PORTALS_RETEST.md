# POST_FIX_ALL_PORTALS_RETEST
Date: 2026-04-25.

## All 6 realm logins — 6/6 PASS
```
CLIENT  trader                login=302 session=200 realm=CLIENT   role=TRADER          mustChangePassword=false
BROKER  admin@halcyonfx.com   login=302 session=200 realm=BROKER   role=BROKER_ADMIN    mustChangePassword=false
BROKER  manager@halcyonfx.com login=302 session=200 realm=BROKER   role=BROKER_MANAGER  mustChangePassword=false
INFRAOS admin@aeronex.io      login=302 session=200 realm=INFRAOS  role=PROVIDER_ADMIN  mustChangePassword=false
INFRAOS security@aeronex.io   login=302 session=200 realm=INFRAOS  role=SECURITY        mustChangePassword=false
INFRAOS support@aeronex.io    login=302 session=200 realm=INFRAOS  role=SUPPORT         mustChangePassword=false
```

## Realm boundaries — all correct
### CLIENT session
```
200  /api/quotes?symbols=EURUSD,XAUUSD
200  /api/trades
403  /api/feed-providers           (Realm not permitted)
403  /api/services                 (Realm not permitted)
403  /api/tenants/BRK-1001/feed-bindings  (Realm not permitted)
```
### BROKER session (admin)
```
403  /api/feed-providers
403  /api/services
403  /api/tenants/BRK-1001/feed-bindings
```
### INFRAOS session (admin)
```
200  /api/feed-providers  (FP-TD1 twelve-data PROD default …)
200  /api/services        (Core API, Auth Gateway, …)
200  /api/tenants/BRK-1001/feed-bindings  (FP-TD1 PROD isDefault:true)
```

## Localhost-only 2FA bypass — intact
- All six logins succeed without a TOTP code → bypass active on localhost.
- Bypass condition in `aeronex-api/src/lib/auth.ts` is unchanged; it remains gated by `isLocalAuthHost(process.env.NEXTAUTH_URL)`.

## Production safety rail — intact (5/5)
```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```
When `DISABLE_2FA_FOR_LOCAL_TESTING=1` is paired with a non-localhost host, the API aborts with `exitCode=1` at boot. Verified.

## Cross-origin browser-style e2e — PASS
Verified programmatically with `Origin: http://localhost:4100` against `http://localhost:4103`:
1. `GET /api/auth/csrf`  → 200, ACAO+ACAC set, CSRF cookies issued
2. `POST /api/auth/callback/credentials` → 302, Set-Cookie `authjs.session-token`
3. `GET http://localhost:4100/api/me` (same-origin through portal rewrite) → 200 with realm/role/tenant

## PM2 runtime
```
id  name             status   restarts
 0  aeronex-api      online       1
 4  aeronex-broker   online       2
 2  aeronex-client   online       2
 5  aeronex-infraos  online       2
```
No startup errors. Recent API error log contains only `CredentialsSignin` entries (bad passwords entered by the tester before the reset) — no 500, no CORS, no CSRF, no schema errors.

## Failures
**None.**
