# ALL_REALM_AUTH_RETEST_REPORT
Date: 2026-04-25. Target: `http://localhost:4103`.

## Login matrix — 6/6 PASS
```
CLIENT  trader                 login=302  session=200  realm=CLIENT    role=TRADER
BROKER  admin@halcyonfx.com    login=302  session=200  realm=BROKER    role=BROKER_ADMIN
BROKER  manager@halcyonfx.com  login=302  session=200  realm=BROKER    role=BROKER_MANAGER
INFRAOS admin@aeronex.io       login=302  session=200  realm=INFRAOS   role=PROVIDER_ADMIN
INFRAOS security@aeronex.io    login=302  session=200  realm=INFRAOS   role=SECURITY
INFRAOS support@aeronex.io     login=302  session=200  realm=INFRAOS   role=SUPPORT
```

## Realm boundary matrix
### CLIENT session
```
200  /api/quotes?symbols=EURUSD,XAUUSD
200  /api/trades                                  (tenant-scoped BRK-1001)
403  /api/feed-providers                          (Realm not permitted)
403  /api/services                                (Realm not permitted)
403  /api/tenants/BRK-1001/feed-bindings          (Realm not permitted)
```
### BROKER session
```
403  /api/feed-providers
403  /api/services
403  /api/tenants/BRK-1001/feed-bindings
```
### INFRAOS session
```
200  /api/feed-providers
200  /api/services
200  /api/tenants/BRK-1001/feed-bindings
```

## Verdict
**All realm logins working, all realm boundaries enforced, tenant scoping intact.**
Raw JSON: [FINAL_ALL_PORTALS_RECHECK_2026-04-25/retest.json](retest.json).
