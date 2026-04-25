# NO-SEED PRODUCTION REPORT
Date: 2026-04-24

## Objective
Make it impossible to run the Prisma seed against a production database by any normal code path, and make it impossible to start the API with any "shared test credentials" override flag still set.

## Layered defences

### Layer 1 — Seed refuses prod at entry
[aeronex-api/prisma/seed.ts](aeronex-api/prisma/seed.ts) (already hardened in previous pass):

```ts
if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_INSECURE_DEFAULTS !== "1") {
  console.error("[SEED FATAL] Refusing to run against a production database with insecure defaults.");
  process.exit(1);
}
```

### Layer 2 — env-guard fatal-exits the API on the override flag
[aeronex-api/src/lib/env-guard.ts](aeronex-api/src/lib/env-guard.ts):

```ts
if (process.env.SEED_ALLOW_INSECURE_DEFAULTS === "1") {
  issues.push("DANGEROUS: SEED_ALLOW_INSECURE_DEFAULTS=1 — seed with shared TOTP secret + known password. Must be unset in production.");
}
```

The API process fatally exits on startup if any of:
- `NEXT_PUBLIC_DEMO_MODE=1`
- `DISABLE_2FA_FOR_LOCAL_TESTING=1`
- `NEXT_PUBLIC_ALLOW_MOCK=1`
- `SEED_ALLOW_INSECURE_DEFAULTS=1`

is set while bound to a non-localhost production host.

### Layer 3 — No build/runtime path invokes the seed
Grep `prisma/seed` across `aeronex-api/src/**` → **0 matches**. The seed is invoked exclusively via `npx tsx prisma/seed.ts`, never from any server code, startup hook, or instrumentation.

### Layer 4 — Seed default credentials are overridable
`SEED_TOTP_SECRET` and `SEED_DEFAULT_PASSWORD` env vars override the insecure literals. Even under the (intentionally hard-to-reach) dev path, an operator running the seed in staging can inject unique values.

## Evidence

### Seed refuses prod (direct test)

```
PS> $env:NODE_ENV="production"; npx tsx prisma/seed.ts
[SEED FATAL] Refusing to run against a production database with insecure defaults.
  This seed installs a shared TOTP secret and a known default password.
  Set SEED_ALLOW_INSECURE_DEFAULTS=1 only if you fully understand the risk.
```
(exit code 1)

### env-guard fatal on dangerous override flag (scripts/twelve-only-negative-test.ts)

```
⚠  DANGEROUS: SEED_ALLOW_INSECURE_DEFAULTS=1 — seed with shared TOTP secret + known password. Must be unset in production.
FATAL: Refusing to start with insecure configuration in production.
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
```

## Shared-test-credentials hardening summary

| Vector | Status |
|---|---|
| Fixed TOTP secret for all seed users (`JBSWY3DPEHPK3PXP`) | **Overridable via `SEED_TOTP_SECRET`**; documented for rotation |
| Default password `test123` | **Overridable via `SEED_DEFAULT_PASSWORD`**; documented for rotation |
| `DISABLE_2FA_FOR_LOCAL_TESTING` in auth.ts | **Localhost-only** — cannot activate on a production host regardless of NODE_ENV |
| `NEXT_PUBLIC_DEMO_MODE` auto-auth in terminals | **Localhost-only** — ignored in production |
| Seed invocation from app code | **None** |
| Seed invocation from deploy scripts | **None in repo** (no CI/CD seed step exists) |

## Residual risk + required production rotation

The seed literals still exist **in source code** as dev defaults and will continue to ship in the repo. Any environment where the seed has already been executed inherits shared credentials. Those users must be rotated.

See [HISTORIC_SEED_USER_CLEANUP_LIST.md](HISTORIC_SEED_USER_CLEANUP_LIST.md) for the full rotation worklist.

## Classification

- Seed execution against prod DB: **BLOCKED** (seed.ts entry guard)
- API startup with seed override flag on real prod host: **BLOCKED** (env-guard)
- Seed invocation from application code: **NONE**
- 2FA bypass on prod host: **BLOCKED** (auth.ts)
- Historic seeded credentials: **OPEN (rotation list provided)**
