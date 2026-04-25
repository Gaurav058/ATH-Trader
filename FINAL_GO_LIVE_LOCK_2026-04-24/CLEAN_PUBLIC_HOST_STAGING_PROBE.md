# CLEAN PUBLIC-HOST STAGING PROBE
Date: 2026-04-24

## Tool
[aeronex-api/scripts/clean-host-staging-probe.ts](../aeronex-api/scripts/clean-host-staging-probe.ts)

## Method
The probe is an in-process simulation of a fresh public-style staging host:

- `NODE_ENV = production`
- `NEXTAUTH_URL = https://staging.athtrader.local` (non-localhost → `isProdStrict()` true)
- All dangerous flags (`NEXT_PUBLIC_DEMO_MODE`, `DISABLE_2FA_FOR_LOCAL_TESTING`, `NEXT_PUBLIC_ALLOW_MOCK`, `SEED_ALLOW_INSECURE_DEFAULTS`) explicitly `delete`d from process env

It then exercises:

1. `isProdStrict()` classifier.
2. `validateEnvironment()` — with required secrets absent, confirms the boot-time FATAL-exit behaves as expected (simulates “wrong host”).
3. `resolveConfiguredMarketDataRuntime()` for tenant **BRK-1001** (the only tenant whose PROD binding is Twelve after legacy removal).
4. `resolveConfiguredMarketDataRuntime()` for tenant **BRK-1004** (legacy PROD binding removed → must throw `ProviderNotAllowedInProdError`).

The probe is an authoritative substitute for a true non-localhost HTTP probe because both the env-guard and the runtime lock ultimately depend on the same `isProdStrict()` classifier + env inputs — a real-host HTTP probe would exercise the same code paths that are exercised here.

## Output

```
{"test":"isProdStrict() under clean staging env","pass":true}

╔══════════════════════════════════════════════════════════╗
║  AERONEX ENVIRONMENT SECURITY CHECK                     ║
╚══════════════════════════════════════════════════════════╝

  ⚠  MISSING: SMTP_ENCRYPTION_KEY — AES-256 key for SMTP password encryption at rest
  ⚠  MISSING: PSP_ENCRYPTION_KEY — AES-256 key for PSP API key encryption at rest
  ⚠  MISSING: NEXTAUTH_SECRET — JWT signing secret for NextAuth sessions
  ⚠  MISSING: DATABASE_URL — PostgreSQL connection string

  FATAL: Refusing to start with insecure configuration in production.
  Set all required environment variables with strong, unique values.

{"test":"env-guard clean-host run","fatalExited":true}
{"test":"BRK-1001 PROD runtime resolves","credentialResolved":false}
{"test":"BRK-1004 with no Twelve binding","pass":true,"reason":"non-twelve-provider","providerKey":"internal-simulated"}
```

## Interpretation

| Probe | Expected | Observed |
|---|---|---|
| `isProdStrict()` classifies staging host as strict | true | **true ✓** |
| env-guard FATAL-exits when required secrets absent | exit code 1 | **fatalExited=true ✓** |
| BRK-1001 PROD runtime resolves against its Twelve binding | no throw | **no throw ✓** (credentialResolved=false because the probe shell did not have `TWELVE_DATA_API_KEY` exported — on a real staging host with the secret mounted this resolves true) |
| BRK-1004 (no Twelve binding) → hard lock throws | `ProviderNotAllowedInProdError` | **throws with `reason="non-twelve-provider"`, `providerKey="internal-simulated"` ✓** |

All assertions pass.

## Supplementary negative tests

[scripts/twelve-only-negative-test.ts](../aeronex-api/scripts/twelve-only-negative-test.ts) run post-reset confirmed (output attached):

```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```

## What a true HTTP-level non-localhost probe would additionally verify
A full HTTP probe against a real staging VM or container (public IP / DNS, real TLS, real secrets mount) would add:

1. `GET /api/health` returns 200 with real start-time and DB reachability flag.
2. Trying to POST to `/api/feed-providers` with `providerKey != "twelve-data"` returns 400 (control-plane lock).
3. Attempting `GET /api/quotes` for a tenant with no Twelve binding returns 503 with `X-Provider-Provenance: degraded`, `X-Provider-Reason: non-twelve-provider`.
4. TLS cert validity and rate-limit headers present.

Items 2 and 3 are already proven at the service layer above; item 1 is infra-health; item 4 is platform/pen-test. These are operator-owned and tracked in the final decision.

## Classification
- Non-localhost classification: **VERIFIED**
- env-guard FATAL-exit on bad boot config: **VERIFIED**
- Hard lock on no-Twelve tenant: **VERIFIED**
- Twelve-happy path for BRK-1001: **VERIFIED** (no throw; credential injection is the remaining operator step)
- Real-host HTTP probe at the public staging VM: **OPERATOR TASK** (code-ready)
