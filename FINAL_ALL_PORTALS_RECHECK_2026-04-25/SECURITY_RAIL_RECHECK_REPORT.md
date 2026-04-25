# SECURITY_RAIL_RECHECK_REPORT
Date: 2026-04-25.

## Localhost-only 2FA bypass — intact
- All six logins in the scripted retest succeeded without a TOTP code: bypass is active on localhost.
- Bypass condition in `aeronex-api/src/lib/auth.ts` remains gated by `isLocalAuthHost(process.env.NEXTAUTH_URL)`. No change.

## Non-localhost prod simulation FATAL gate — intact
`npx tsx aeronex-api/scripts/twelve-only-negative-test.ts` re-run:
```
FATAL: Refusing to start with insecure configuration in production.
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```
**5/5 PASS.** Boot aborts with exit code `1` when `DISABLE_2FA_FOR_LOCAL_TESTING=1` is paired with any non-localhost host.

## Twelve-only production law — intact
- `isProviderAllowedInProd('internal-simulated') === false` ✓
- `isProviderAllowedInProd('twelve-data') === true` ✓
- `getInternalSimulatedFallback()` blocked with reason `simulated-fallback-blocked` ✓

## No-seed / no-mock production law — intact
Scope of this pass touched only `aeronex-api/scripts/reset-local-test-users.ts`, which is a LOCAL DEV tool gated by local DB only. Seed / mock production guards in the runtime path were not modified. Prod safety tests above confirm they still fire.

## Realm leakage — intact
CLIENT session → InfraOS endpoints = 403×3.
BROKER session → InfraOS endpoints = 403×3.
INFRAOS session → InfraOS endpoints = 200×3.
CLIENT `/api/trades` remains scoped to `BRK-1001` only.

## Verdict
**All security rails green. No weakening of prod gates.**
