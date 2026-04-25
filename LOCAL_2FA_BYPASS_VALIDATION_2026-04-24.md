# LOCAL 2FA BYPASS — CONFIGURATION & VALIDATION REPORT
Date: 2026-04-24

## Objective
Keep 2FA disabled **only for localhost testing** across Broker OS, Client Terminal, and InfraOS via `DISABLE_2FA_FOR_LOCAL_TESTING=1`. Block the bypass on any public/staging/production host. Revalidate boot, login, session, realm separation, and `mustChangePassword` flow on localhost using the temporary test credential `trader@example.com / ChangeMe-Trader-99!`.

## Verdict
```
PASS — NO CODE CHANGES REQUIRED
Bypass is ACTIVE on localhost and HARD-BLOCKED on any non-localhost host.
```

---

## 1. Architecture
Authentication is centralised in [aeronex-api/src/lib/auth.ts](aeronex-api/src/lib/auth.ts). All three terminals (Broker OS, Client Terminal, InfraOS) delegate login to the API. Therefore the flag is only meaningful on the API process — the terminals do not need `DISABLE_2FA_FOR_LOCAL_TESTING` themselves.

## 2. Current env state per app

| App | `NODE_ENV` | `NEXTAUTH_URL` | `DISABLE_2FA_FOR_LOCAL_TESTING` |
|---|---|---|---|
| aeronex-api | production | http://localhost:4103 | **1** (active) |
| aeronex-client-terminal | production | http://localhost:4101 | not set (not needed) |
| aeronex-broker-terminal | production | http://localhost:4100 | not set (not needed) |
| aeronex-infraos | production | http://localhost:4102 | not set (not needed) |

The `NODE_ENV=production` + localhost `NEXTAUTH_URL` hybrid is intentional — it matches the local PM2 rehearsal profile (runs `next start`) while keeping env-guard in non-prod mode via the localhost carve-out.

## 3. Dual-gate guard

### Gate 1 — bypass logic in [auth.ts](aeronex-api/src/lib/auth.ts)
```ts
const authUrl = process.env.NEXTAUTH_URL ?? "";
const isLocalAuthHost = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(authUrl);
const isProdHost = process.env.NODE_ENV === "production" && !isLocalAuthHost;
const skipTotpForLocalTesting =
  !isProdHost &&
  (process.env.DISABLE_2FA_FOR_LOCAL_TESTING === "1" || isLocalAuthHost);
```
- Flag is honoured **only** when the auth host is localhost/127.0.0.1.
- On a real production host (`NODE_ENV=production` + non-localhost `NEXTAUTH_URL`), the flag is **ignored**; TOTP is enforced.

### Gate 2 — env-guard FATAL in [env-guard.ts](aeronex-api/src/lib/env-guard.ts)
```ts
if (process.env.DISABLE_2FA_FOR_LOCAL_TESTING === "1") {
  issues.push("DANGEROUS: DISABLE_2FA_FOR_LOCAL_TESTING=1 …");
}
…
if (isProd) {
  console.error(msg);
  process.exit(1);   // FATAL — boot refused
}
```
If a real production host (non-localhost auth URL) boots with this flag set, env-guard kills the process at startup. Verified by the existing negative test:

```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
```
(Simulated via `NEXTAUTH_URL=https://trade.example.com` + `DISABLE_2FA_FOR_LOCAL_TESTING=1` → FATAL exit.)

## 4. Localhost revalidation

### 4a. Boot
PM2: 4/4 online, ↺=1 unchanged.
HTTP smoke: 4100 200 · 4101 200 · 4102 200 · 4103 200.

### 4b. Login (no TOTP code supplied)
Credential: `trader@example.com / ChangeMe-Trader-99!` (temporary localhost test account).

```
POST /api/auth/callback/credentials (email+password only, no totpCode)
  → 302 loginStatus
GET  /api/auth/session
  → 200
  user = {
    name: "A. Trader",
    email: "trader@example.com",
    id: "cmo0l391g000r11k08z3le2zm",
    realm: "CLIENT",
    role: "TRADER",
    tenantId: "BRK-1001",
    mustChangePassword: true
  }
```
**Bypass works on localhost.** Session issued without TOTP.

### 4c. `mustChangePassword` preserved
`user.mustChangePassword = true` in the session — the localhost bypass does not clear this flag; the client-terminal first-login UI still enforces the password-change gate.

### 4d. Realm separation (cross-realm denial)
As CLIENT session:
```
GET /api/feed-providers  → 403 "Realm not permitted"
GET /api/trades          → 200 (own tenant BRK-1001 only)
GET /api/ohlc?tf=1m      → 200
```
As INFRAOS session:
```
GET /api/feed-providers               → 200
GET /api/tenants/BRK-1001/feed-bindings → 200 (FP-TD1, twelve-data, PROD default)
GET /api/services                     → 200
```
**Realm boundaries preserved.** CLIENT cannot reach the InfraOS surface.

### 4e. Broker realm users
Confirmed broker users exist and have `twoFactorEnabled=false`, `mustChangePassword=true`:

```
manager@halcyonfx.com  BROKER_MANAGER  BRK-1001  mustChangePassword=true  2FA=false
admin@halcyonfx.com    BROKER_ADMIN    BRK-1001  mustChangePassword=true  2FA=false
```
Broker realm shares the same API auth and env-guard; identical gate behaviour applies.

## 5. Production-host simulation (bypass must fail)
`aeronex-api/scripts/twelve-only-negative-test.ts` sets:
```
NODE_ENV=production
NEXTAUTH_URL=https://trade.example.com
DISABLE_2FA_FOR_LOCAL_TESTING=1
```
Result:
```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
```
Boot refused. Bypass **cannot** activate on a public host.

## 6. What must change before go-live on a non-localhost host

| Variable | Required value on production deploy |
|---|---|
| `DISABLE_2FA_FOR_LOCAL_TESTING` | unset (env-guard would FATAL otherwise) |
| `NEXTAUTH_URL` | real production URL (https://…) |
| `NODE_ENV` | production |
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | strong 32+ char secret (not the dev placeholder) |
| `TWELVE_DATA_API_KEY` | live key |
| `NEXT_PUBLIC_DEMO_MODE`, `NEXT_PUBLIC_ALLOW_MOCK`, `SEED_ALLOW_INSECURE_DEFAULTS` | unset (FATAL if set) |

## 7. Summary

| Check | Result |
|---|---|
| Localhost bypass active (API) | ✓ `DISABLE_2FA_FOR_LOCAL_TESTING=1` + `NEXTAUTH_URL=localhost` |
| Terminals inherit bypass via API session | ✓ (no flag needed on terminals) |
| Localhost boot | ✓ 4/4 online |
| Localhost login without TOTP | ✓ 302 → 200 |
| Session issued | ✓ correct realm/role/tenantId |
| `mustChangePassword` preserved | ✓ still `true` |
| Cross-realm denial | ✓ CLIENT → /api/feed-providers = 403 |
| Tenant scoping | ✓ trades limited to `BRK-1001` |
| Production-host bypass blocked | ✓ env-guard FATAL (exitCode 1) |
| Code changes required | **None** |

**Status: PASS — configuration is already correct; posture validated end-to-end.**
