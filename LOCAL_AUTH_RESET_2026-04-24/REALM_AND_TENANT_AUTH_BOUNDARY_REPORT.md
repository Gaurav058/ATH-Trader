# REALM_AND_TENANT_AUTH_BOUNDARY_REPORT
Scope: localhost / dev only. Date: 2026-04-24.

Same retest run as [LOCAL_AUTH_RETEST_RESULTS.md](LOCAL_AUTH_RETEST_RESULTS.md).

## Boundary probes (live HTTP against 127.0.0.1:4103)

### CLIENT session → must be denied on InfraOS-scoped APIs, allowed on its own
| Path | Expected | Actual | Pass |
|---|---|---|---|
| GET `/api/quotes?symbols=EURUSD,XAUUSD` | 200 | **200** `[]` | ✓ |
| GET `/api/trades` | 200, tenant-scoped to BRK-1001 | **200** `[{"id":"T-20260423-259215","tenantId":"BRK-1001",…}]` | ✓ |
| GET `/api/feed-providers` | 403 | **403** `{"error":"Realm not permitted"}` | ✓ |
| GET `/api/services` | 403 | **403** `{"error":"Realm not permitted"}` | ✓ |
| GET `/api/tenants/BRK-1001/feed-bindings` | 403 | **403** `{"error":"Realm not permitted"}` | ✓ |

### BROKER session (BROKER_ADMIN) → also blocked on InfraOS-only APIs
| Path | Expected | Actual | Pass |
|---|---|---|---|
| GET `/api/feed-providers` | 403 | **403** `{"error":"Realm not permitted"}` | ✓ |
| GET `/api/services` | 403 | **403** `{"error":"Realm not permitted"}` | ✓ |
| GET `/api/tenants/BRK-1001/feed-bindings` | 403 | **403** `{"error":"Realm not permitted"}` | ✓ |

> Design note: Feed providers / services / tenant feed-bindings are InfraOS-realm-only endpoints. Broker admins interact with their tenant via broker-OS endpoints, not these InfraOS APIs. The 403s here prove the InfraOS perimeter is tight against both non-InfraOS realms.

### INFRAOS session (PROVIDER_ADMIN) → permitted
| Path | Expected | Actual | Pass |
|---|---|---|---|
| GET `/api/feed-providers` | 200 | **200** (5 providers incl. FP-TD1 twelve-data) | ✓ |
| GET `/api/services` | 200 | **200** (Core API / Auth Gateway / …) | ✓ |
| GET `/api/tenants/BRK-1001/feed-bindings` | 200 | **200** `FP-TD1 PROD isDefault:true` | ✓ |

## Tenant scoping
- CLIENT trader@example.com has `tenantId=BRK-1001` in session.
- `/api/trades` returns only trade `T-20260423-259215` tied to `tenantId:BRK-1001`.
- No cross-tenant rows leaked.

## Production-host safety rail
Re-ran [aeronex-api/scripts/twelve-only-negative-test.ts](../aeronex-api/scripts/twelve-only-negative-test.ts) with simulated non-localhost production env (`NEXTAUTH_URL=https://trade.example.com`, `NODE_ENV=production`, dangerous flags set):
```
FATAL: Refusing to start with insecure configuration in production.
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true}
```
**5/5 PASS.** Public hosts still refuse `DISABLE_2FA_FOR_LOCAL_TESTING=1`.

## Verdict
All realm and tenant boundaries **preserved**. Localhost bypass does not weaken production rails.
