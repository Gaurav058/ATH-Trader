# Security Hardening Report — 2026-04-25

## 1. 2FA Triple-Gate

**File:** [aeronex-api/src/lib/auth.ts](../aeronex-api/src/lib/auth.ts)

`shouldSkipTotp(req: Request): boolean` returns `true` only if **all** of:

1. `DISABLE_2FA_FOR_LOCAL_TESTING === "1"` (explicit opt-in)
2. `!isProdHost` — `NODE_ENV !== "production"` OR `NEXTAUTH_URL` is on localhost
3. `aeronexEnv !== "prod"` — operator-set tag overrides URL inference
4. `requestIsLocalhost(req)` — per-request `Host` header matches `LOCALHOST_HOSTNAME_RE`

Boot guard `env-guard.ts` additionally **refuses to start** if the bypass is on
and `AERONEX_ENV=prod`. Documented in [docs/SECURITY_2FA_BYPASS.md](../docs/SECURITY_2FA_BYPASS.md).

## 2. Mock-Data Removal

`mock-data.ts` deleted from both portals. 18 pages updated to use API data
or honest empty state. Verified via:

```powershell
rg "@/lib/mock-data" aeronex-broker-terminal aeronex-infraos aeronex-client-terminal
# → only doc references remain (no source code)
```

## 3. Trader-Agreement Re-Acceptance

Schema (additive, nullable):

```prisma
model User   { acceptedTraderAgreementVersion Int? }
model Tenant { traderAgreementVersion         Int? }
```

Migration: `prisma/migrations/20260425042109_trader_agreement_versioning/migration.sql`.

Endpoints:

- `GET  /api/agreement/status` → `{ currentVersion, acceptedVersion, mustReAccept }`
- `POST /api/agreement/accept` → body `{ version }`, audited as `TRADER_AGREEMENT_ACCEPTED`

Gating is opt-in per tenant — broker leaves `traderAgreementVersion=null` until
they want to enforce.

## 4. Zod Env Surface

`src/lib/env.ts` — `loadEnv()` parses `process.env` against a Zod schema. Throws
with a structured error listing every missing/invalid variable. `env-guard.ts`
remains the boot-time refusal layer; `env.ts` is the typed-access layer for app
code.

## 5. Pre-Trade Risk Engine

`src/lib/risk-engine.ts` — pure, dependency-free validators:

- `checkPositiveVolume`, `checkPositivePrice`
- `checkMaxNotional`, `checkMaxLeverage`
- `checkSymbolAllowDeny`
- `checkSessionWindow`, `checkNewsBlackout`
- `checkMarginUtilisation`
- composer `runPreTradeChecks` + `isOrderAllowed`
- `simulateAccountState` → `OK | MARGIN_CALL | STOP_OUT`

**46 unit tests** in `tests/risk-engine.test.ts` — all passing
(`npm test` in `aeronex-api`).

API exposure: `POST /api/risk/simulate` (authenticated, deterministic, no side
effects).

## 6. Audit Trail

All security-relevant mutations write `AuditEntry` rows via the centralised
`audit()` helper (`src/lib/audit.ts`):

- TRADER_AGREEMENT_ACCEPTED (INFO)
- TRADE_AUTO_LIQUIDATE (CRIT)
- ACCOUNT_AUTO_FREEZE (CRIT)

## 7. Honest Gaps

See [../docs/release/v1.1-roadmap.md](../docs/release/v1.1-roadmap.md).
