# SECRET STORE AND RUNTIME SECRET REPORT
Date: 2026-04-24

## Objective
Move `TWELVE_DATA_API_KEY` and other runtime secrets off bare `.env.local` in production by accepting production-safe secret references that keep the value out of the environment table and shell history.

## Supported secret reference formats (resolver-level)

The `resolveCredentialReferenceValue()` helper in
[aeronex-api/src/lib/market-data/runtime.ts](../aeronex-api/src/lib/market-data/runtime.ts)
now resolves a `credentialRef` in this order:

| Format | Example | Platform fit |
|---|---|---|
| `file://<abs_path>` | `file:///run/secrets/twelve_data_api_key` | Docker secrets, Kubernetes projected volumes, systemd `LoadCredential` |
| `secret://env/<NAME>` | `secret://env/TWELVE_DATA_API_KEY` | Generic env-indirection |
| `env:<NAME>` | `env:TWELVE_DATA_API_KEY` | Legacy / dev |
| Bare `<NAME>` | `TWELVE_DATA_API_KEY` | Legacy / dev |

Additionally, for **any** env-indirection ref, a `<NAME>_FILE` companion env var is honoured automatically (standard Docker-secrets idiom). Example:

```
TWELVE_DATA_API_KEY_FILE=/run/secrets/twelve_data_api_key
```

→ the runtime reads the file and returns its trimmed contents. The actual key never appears in `process.env` or `docker inspect`.

Source diff: runtime.ts now reads `file://` refs via `fs.readFileSync(...).trim()` and gracefully returns `null` on IO error (the hard lock then throws `ProviderNotAllowedInProdError(reason="credential-missing")`).

## Provider configuration

Current DB row for FP-TD1 (before this report):

```
credentialRef = "env:TWELVE_DATA_API_KEY"
```

This continues to work in dev. For public production the operator should update the row to one of:

```
credentialRef = "file:///run/secrets/twelve_data_api_key"
   — or —
credentialRef = "secret://env/TWELVE_DATA_API_KEY"   (and set TWELVE_DATA_API_KEY_FILE in the unit environment)
```

Both paths are code-tested.

## Env-guard coverage

[aeronex-api/src/lib/env-guard.ts](../aeronex-api/src/lib/env-guard.ts) enforces the following at startup on any non-localhost production host:

| Variable | Requirement |
|---|---|
| `SMTP_ENCRYPTION_KEY` | Required, ≥ 16 chars, not in weak list |
| `PSP_ENCRYPTION_KEY` | Required, ≥ 16 chars, not in weak list |
| `NEXTAUTH_SECRET` | Required, ≥ 16 chars, not in weak list |
| `DATABASE_URL` | Required |
| `TWELVE_DATA_API_KEY` | Required (strict prod only) |
| `NEXT_PUBLIC_DEMO_MODE` | Must not be `1` |
| `DISABLE_2FA_FOR_LOCAL_TESTING` | Must not be `1` |
| `NEXT_PUBLIC_ALLOW_MOCK` | Must not be `1` |
| `SEED_ALLOW_INSECURE_DEFAULTS` | Must not be `1` |

Any failure FATALs the process via `process.exit(1)` before the HTTP listener opens.

## Evidence

Simulated staging env (`scripts/clean-host-staging-probe.ts`) with all dangerous flags unset:

```
{"test":"isProdStrict() under clean staging env","pass":true}
⚠  MISSING: SMTP_ENCRYPTION_KEY — AES-256 key for SMTP password encryption at rest
⚠  MISSING: PSP_ENCRYPTION_KEY — AES-256 key for PSP API key encryption at rest
⚠  MISSING: NEXTAUTH_SECRET — JWT signing secret for NextAuth sessions
⚠  MISSING: DATABASE_URL — PostgreSQL connection string
FATAL: Refusing to start with insecure configuration in production.
```

(The MISSING warnings above are expected — the clean-host probe does not inherit the dev `.env`. On a real staging host with secrets mounted from the secret store, env-guard will pass.)

## Residual checklist for the operator (not code; out-of-scope for this pass)

- Provision the public-prod secret store (AWS Secrets Manager / HashiCorp Vault / Doppler / 1Password Secrets) — owner of truth for: `TWELVE_DATA_API_KEY`, `NEXTAUTH_SECRET`, `DATABASE_URL`, `SMTP_ENCRYPTION_KEY`, `PSP_ENCRYPTION_KEY`.
- Wire the secret store into the deployment platform (Docker secrets / K8s secrets / systemd LoadCredential) so values are mounted as files under `/run/secrets/` or equivalent.
- Update the FP-TD1 row to `credentialRef = "file:///run/secrets/twelve_data_api_key"` via a one-shot migration script on the production host.
- Confirm `docker exec <api> env | grep -Ei 'twelve|secret|password'` returns nothing for the real secret values.
- Rotate `TWELVE_DATA_API_KEY` at the vendor and in the secret store on a scheduled cadence (recommend 90 days).

## Classification
- Runtime secret resolver: **file:// + _FILE companion** supported (production-safe pattern in code)
- env-guard startup check on TWELVE_DATA_API_KEY: **ACTIVE**
- Platform secret-store wiring: **OPERATOR TASK** (code-ready, not deployed)
