# AeroNex Prod QA Cutover — Gate-by-Gate Execution Plan

> **Audience**: solo operator preparing the AeroNex prod stack for operational
> testing across InfraOS, BrokerOS, Client, and api portals on a single Twelve
> Data feed binding, with QA tenant `BRK-QA-001` as the isolation boundary.
>
> **Read order**: This doc is the punch-list. `PROD_QA_CUTOVER.md` is the
> reference. Use both side-by-side — this one for "what command do I run next",
> that one for "why am I doing this".
>
> **Rule**: every gate has an *Exit Criterion*. Do not advance to the next gate
> until the exit criterion is green. Going out of order will mask failures.

---

## Gate Map

| # | Gate                         | Output                                        | Estimated time |
|---|------------------------------|-----------------------------------------------|----------------|
| 1 | Prod environment variables   | Vercel prod env complete, build redeployed    | 15–20 min      |
| 2 | Database baseline            | FP-TWELVE row + QA tenant + binding + users   | 20–30 min      |
| 3 | Deploy verification          | Latest commit live; smoke test 200 OK         | 5–10 min       |
| 4 | Feed pipeline sanity         | Quote/OHLC/SSE/lookup all return live data    | 10–15 min      |
| 5 | Trade execution sanity       | End-to-end buy → fill → P&L → close → settle  | 15–20 min      |
| 6 | Failure-mode safety net      | Kill switch + bad-key + orphan binding tested | 15–20 min      |

Total: ~90 minutes of focused operator work, end-to-end.

---

## Gate 1 — Prod environment variables

**Goal**: every variable the runtime hard-locks on is set in Vercel prod, the
build picks them up, and nothing in the env unlocks a fallback path.

### 1.1  Set the variables

In Vercel → Project Settings → Environment Variables (Production scope only):

| Variable                        | Value / source                                                          | Notes                                                                |
|---------------------------------|--------------------------------------------------------------------------|----------------------------------------------------------------------|
| `TWELVE_DATA_API_KEY`           | Your Twelve Data API key                                                | From `twelvedata.com → Account → API Keys`. Asserted by `env-guard`. |
| `TWELVE_FEED_PROVIDER_ID`       | `FP-TWELVE`                                                              | Must match the FeedProvider row ID in Gate 2.                        |
| `INTERNAL_SMOKE_TEST_TOKEN`     | 32+ char random string                                                  | `openssl rand -hex 32`. NEVER reuse operator passwords.              |
| `AERONEX_APEX_DOMAIN`           | `rahmahbox.com`                                                          | Apex without scheme, no trailing slash. **Canonical value.**         |
| `AERONEX_ENV`                   | `prod`                                                                   | Read by `env-guard` to force strict-prod even when `NODE_ENV` lies.  |
| `NEXTAUTH_URL`                  | `https://api.rahmahbox.com`                                              | MUST be a real prod URL — this is what triggers `isProdStrict()`.    |
| `NEXTAUTH_SECRET`               | 32+ char random string                                                  | `openssl rand -hex 32`. Required by env-guard.                       |
| `AUTH_SECRET`                   | 32+ char random string                                                  | Fallback for `credential-cipher` if `AERONEX_CREDENTIAL_KEY` unset.  |
| `AERONEX_CREDENTIAL_KEY`        | 32-byte hex or base64 string                                            | `openssl rand -hex 32`. Master key for `credentialSecret` AES-GCM.   |
| `PSP_ENCRYPTION_KEY`            | 32-byte hex string                                                      | Required by env-guard. Encrypts PSP integration secrets.             |
| `SMTP_ENCRYPTION_KEY`           | 32-byte hex string                                                      | Required by env-guard. Encrypts SMTP credentials.                    |
| `DATABASE_URL`                  | Neon prod pooled connection                                              | Format: `postgresql://...?sslmode=require&pgbouncer=true`.           |
| `DIRECT_URL`                    | Neon prod direct connection (for migrations)                            | Same host, no pgbouncer. Used by Prisma `directUrl`.                 |

### 1.2  Confirm what is NOT set

Run this in your terminal against the Vercel project — anything `true` here
re-opens fallback or insecure paths and MUST be removed before continuing:

```bash
vercel env ls production | grep -iE 'DEMO_MODE|ALLOW_MOCK|DISABLE_2FA|SEED_ALLOW_INSECURE_DEFAULTS|NEXT_PUBLIC_ALLOW_MOCK'
```

Expected output: empty. If any line returns, `vercel env rm <NAME> production`
each one and continue.

### 1.3  Twelve Data plan capacity check

The free tier (8 req/min) will choke. Confirm on your Twelve Data dashboard:

- Plan: Grow or higher (recommended). Confirm requests-per-minute ≥ 55.
- Active WebSocket connections ≥ 3 (one per portal that needs sub-minute ticks).
- API key has access to the markets you plan to trade (FX core is on all plans;
  crypto, indices, and US equities require Grow+ on many plans).

### 1.4  Redeploy

```bash
cd aeronex-api
vercel --prod
```

Or trigger a redeploy from the Vercel dashboard so the new env vars are baked
into the running build.

### Exit Criterion — Gate 1

- `vercel env ls production` shows all required variables from the table above are present.
- The deprecated/insecure variables are absent.
- The most recent prod deployment was built AFTER you set the env vars.

---

## Gate 2 — Database baseline

**Goal**: prod DB has `FP-TWELVE`, the QA tenant, the binding, and the three QA
users — and nothing dangerous in `SystemConfig`.

> Run all scripts from the `aeronex-api/` directory with `npx tsx`. The
> `DATABASE_URL` in your local shell must point at PROD for these (or use the
> Vercel CLI `vercel env pull` to source the prod env into `.env.local`).

### 2.1  Verify SystemConfig flags

```bash
cd aeronex-api
npx tsx scripts/release-invariants.ts
```

Expected `systemConfig` entries (or absent, which defaults to false):

- `mt5_connector_prod_eligible` → `false` (or missing)
- `mt5_connector_enabled` → `false` (or missing)
- `bbook_execution_enabled` → `false` (or missing)
- `data_reset_enabled` → `false` (or missing)
- If you've added them: `fastforex_prod_eligible=false`, `iqfeed_prod_eligible=false`.

If any of those say `true` and you don't explicitly want them on, flip them off
in InfraOS before continuing.

### 2.2  Create the FP-TWELVE FeedProvider row

Two paths. Pick the script — it's idempotent and matches the schema exactly.

**Option A — Script (preferred)**:

```bash
cd aeronex-api
npx tsx scripts/create-fp-twelve.ts
```

The script upserts `FP-TWELVE` with:

- `providerKey: "twelve-data"`
- `name: "Twelve Data"`
- `credentialRef: "env:TWELVE_DATA_API_KEY"`
- `enabled: true`
- `mode: PRIMARY`     ← FeedMode enum value
- `state: RUNNING`    ← ServiceState enum value
- `capabilityFlags: { quotes, ohlc, symbolLookup, healthCheck, streaming = true }`

It prints the resulting row as JSON. Confirm `enabled=true`, `providerKey="twelve-data"`,
`state="RUNNING"`, `mode="PRIMARY"`.

**Option B — InfraOS UI (after Gate 2 users are created)**: requires an
INFRAOS PROVIDER_ADMIN, which doesn't exist until step 2.5. So this option is
only useful for re-confirming/editing the row later, not for initial creation.

### 2.3  QA tenant bootstrap — dry run

```bash
cd aeronex-api
npx tsx scripts/qa-tenant-bootstrap.ts --dry-run
```

Read the log output carefully. You should see:

- `tenant.dry-run` for `BRK-QA-001` with `lifecycle=QA_REVIEW`, `environment=PROD`.
- `feed.bind.dry-run` for tenant `BRK-QA-001` → provider `FP-TWELVE`.
- `qa-users.skip` (because `QA_BOOTSTRAP_USERS != 1`).

If you see a `warn` about FP-TWELVE missing — go back to step 2.2.

### 2.4  QA tenant bootstrap — real run (tenant + binding only)

```bash
npx tsx scripts/qa-tenant-bootstrap.ts
```

Expected lines:

- `tenant.upsert` `BRK-QA-001`
- `feed.bind`     `BRK-QA-001` → `FP-TWELVE`

Verify with the existing bindings inspector:

```bash
npx tsx scripts/list-prod-bindings.ts | grep -A4 BRK-QA-001
```

Expected: one row with `provider: FP-TWELVE`, `providerKey: twelve-data`,
`enabled: true`, `state: HEALTHY`.

### 2.5  QA tenant bootstrap — users

Pick three strong passwords (≥12 chars each, mixed case + digits + symbols).

```bash
QA_BOOTSTRAP_USERS=1 \
QA_ADMIN_EMAIL=qa-admin@<your-domain> \
QA_ADMIN_PASSWORD='<≥12-char-strong>' \
QA_BROKER_EMAIL=qa-broker@<your-domain> \
QA_BROKER_PASSWORD='<≥12-char-strong>' \
QA_CLIENT_EMAIL=qa-client@<your-domain> \
QA_CLIENT_PASSWORD='<≥12-char-strong>' \
npx tsx scripts/qa-tenant-bootstrap.ts
```

Expected: three `user.upsert` lines, each with `realm`, `role`, `email`, and a
`totpEnabled` flag.

> **Store the TOTP secrets** the script emits — they are the only seed for the
> authenticator app. Burn them into a password manager immediately.

### 2.6  Symbol/instrument table check

Confirm the symbols you plan to trade exist:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); const rows = await p.symbol.findMany({where:{canonicalSymbol:{in:["EURUSD","GBPUSD","XAUUSD","BTCUSD"]}}, select:{canonicalSymbol:true, assetClass:true}}); console.log(JSON.stringify(rows, null, 2)); await p.$disconnect(); })'
```

Add any missing ones via InfraOS *Symbols → New* (or your seed).

### Exit Criterion — Gate 2

- `FP-TWELVE` exists, enabled, providerKey `twelve-data`, state HEALTHY.
- Tenant `BRK-QA-001` exists with `lifecycle=QA_REVIEW`.
- Binding `BRK-QA-001` → `FP-TWELVE` exists, `environment=PROD`, `isDefault=true`.
- Three QA users exist (INFRAOS, BROKER, CLIENT) with TOTP enrolled.
- SystemConfig has no surprises.

---

## Gate 3 — Deploy verification

**Goal**: confirm the deployed code includes the smoke-test route and the QA
tenant code paths, and that the smoke test passes end-to-end.

### 3.1  Confirm latest commit deployed

```bash
git log -1 --oneline
vercel ls --prod   # or check the dashboard for the latest deploy SHA
```

The SHA in Vercel must match your local HEAD (or be later). If not, push and
redeploy.

### 3.2  Tail Vercel logs for one minute

```bash
vercel logs --prod --since=1m
```

Watch for: Prisma connection errors, missing env var warnings, `isProdStrict()`
assertion failures, `env-guard` FATAL exits. Anything in those families is a
hard stop — fix before continuing.

### 3.3  Hit the smoke test

```bash
TOKEN=<paste the INTERNAL_SMOKE_TEST_TOKEN you set in Gate 1>
APEX=rahmahbox.com

curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test" | jq
```

Expected: HTTP 200, `ok: true`, five `steps` each with `ok: true`:

1. `db.ping`
2. `provider.resolve`           → `providerKey: "twelve-data"`, `strictProd: true`
3. `market.quote.EURUSD`        → `providerKey: "twelve-data"`, `freshness: "HEALTHY"`
4. `market.ohlc.EURUSD.1m`      → `barCount: 10`, `freshness: "HEALTHY"`
5. `market.symbols.lookup.EUR`  → `resultCount >= 1`

If you get HTTP 503, read the failing step's `error` field. Common causes:

- `provider.resolve` fails → `FP-TWELVE` not enabled, or `TWELVE_DATA_API_KEY` not set.
- `market.quote.*` fails → key invalid, quota exhausted, or wrong market on plan.
- `db.ping` fails → `DATABASE_URL` wrong or Neon paused.

### Exit Criterion — Gate 3

- Latest commit SHA matches between local and Vercel prod.
- Smoke test returns HTTP 200, all 5 steps `ok: true`.
- No errors in the last minute of Vercel logs.

---

## Gate 4 — Feed pipeline sanity

**Goal**: confirm the data flowing through the pipeline is actually live, fresh,
and from Twelve Data — not stale, not simulated, not a fallback.

### 4.1  Assert Twelve Data is the actual source

From the smoke-test response in Gate 3, verify:

```jsonc
"detail": {
  "providerKey": "twelve-data",   // NOT "simulated", NOT "internal-simulated"
  "freshness": "HEALTHY"          // NOT "STALE", NOT "FALLBACK", NOT "SIM"
}
```

If `providerKey` is anything other than `twelve-data` in prod, stop. The hard
lock failed. Check `runtime-mode.ts` and `runtime.ts`.

### 4.2  Quote table is being written, not just read

The order engine reads quotes from `prisma.quote`. Confirm it's being populated:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); const rows = await p.quote.findMany({orderBy:{updatedAt:"desc"}, take:5, select:{symbol:true, bid:true, ask:true, providerKey:true, updatedAt:true}}); console.log(JSON.stringify(rows, null, 2)); await p.$disconnect(); })'
```

Expected: 5 rows, all `providerKey: "twelve-data"`, `updatedAt` within last
60 seconds, bid/ask both > 0.

### 4.3  SSE stream emits ticks

Open a browser tab logged in as the QA client trader. In DevTools console:

```js
const es = new EventSource("/api/quotes/stream?symbols=EURUSD");
es.onmessage = (e) => console.log("tick", JSON.parse(e.data));
es.onerror = (e) => console.error("sse-err", e);
```

Expected: a `tick` log line every 1–5 seconds with current bid/ask.

Stop the stream after ~30s: `es.close()`.

### 4.4  OHLC ordering

The smoke-test step 4 already asserts chronological order, but double-check the
chart UI: load EURUSD 1m chart in the Client portal, confirm bars build
left-to-right with no gaps, and the rightmost bar updates live as ticks arrive.

### 4.5  Symbol lookup returns your tradeable set

Repeat the lookup against your real intended symbol set:

```bash
for Q in EUR GBP XAU BTC US100; do
  curl -sS -H "Authorization: Bearer $TOKEN" \
    "https://api.$APEX/api/symbols/lookup?q=$Q&tenantId=BRK-QA-001" | jq '.matches | length'
done
```

Each should return ≥ 1 (or your expected count). A zero here means that asset
class isn't on your Twelve Data plan.

### Exit Criterion — Gate 4

- All five smoke-test steps report `providerKey: "twelve-data"`.
- `Quote` table has rows < 60s old.
- SSE stream emits live ticks in the browser.
- Symbol lookup covers your intended trade universe.

---

## Gate 5 — Trade execution sanity

**Goal**: confirm the order engine fills against the live Twelve Data quote,
positions/P&L update against the same quote stream, and BrokerOS sees what the
Client sees. This is the part the smoke test deliberately does NOT exercise.

### 5.1  Pre-trade state snapshot

As `qa-broker@…` in BrokerOS:

- Navigate to `Tenants → BRK-QA-001 → Accounts`.
- Confirm the QA client trader has an account with a known starting balance
  (set one via the QA admin if blank — e.g. $100,000 paper).
- Note balance, open positions count (should be 0), and equity.

### 5.2  Place a market order from the Client portal

Log in as `qa-client@…`.

- Open the trading panel.
- Select `EURUSD`.
- Order type: `Market`.
- Side: `BUY`.
- Volume: minimum lot (typically 0.01).
- Submit.

Expected:

- The fill price is within ±2 pips of the bid/ask the smoke test returned
  (allowing for natural drift over the elapsed seconds).
- An entry appears in *Positions* with entry price = fill price.
- Floating P&L starts updating live as the EURUSD quote ticks.

### 5.3  Cross-portal visibility

Without logging out of Client, open BrokerOS in a different browser/profile as
`qa-broker@…`:

- Tenant `BRK-QA-001` → *Open Positions* — the new position appears.
- Tenant `BRK-QA-001` → *Trades / Order History* — the market order appears
  with status `FILLED`.
- Tenant `BRK-QA-001` → *Risk* — the exposure for EURUSD reflects the lot size.

In InfraOS as `qa-admin@…`:

- *Tenants → BRK-QA-001* — health card green, last activity timestamp recent.

### 5.4  Close the position

Back in the Client portal, close the EURUSD position at market.

Expected:

- Position disappears from *Open Positions*.
- Realized P&L is recorded in *Trade History*.
- Account balance and equity update consistently.
- BrokerOS *Open Positions* count returns to 0.
- BrokerOS *Trade History* shows the closing order with `FILLED`.

### 5.5  Chart cross-check

In the Client portal, the candle that contains the open and close timestamps
should reflect price activity in the right direction (bullish or bearish wick
through your entry/exit).

### Exit Criterion — Gate 5

- One round-trip BUY → CLOSE on EURUSD executed without error.
- Fill prices reasonable vs the live quote.
- Open + close visible in all three portals.
- P&L math consistent across Client, BrokerOS, and InfraOS.

---

## Gate 6 — Failure-mode safety net

**Goal**: prove the kill switches work and bad states fail closed, not open.
Do these BEFORE you onboard any real tenant.

### 6.1  Tenant kill switch

Suspend the QA tenant:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); await p.tenant.update({where:{id:"BRK-QA-001"}, data:{lifecycle:"SUSPENDED"}}); console.log("suspended"); await p.$disconnect(); })'
```

Now try to log in as each of the three QA users. Expected: all three blocked at
auth time with a tenant-suspended error (the INFRAOS admin may still log in
because they have `tenantId: null` — note that as expected behaviour).

Restore:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); await p.tenant.update({where:{id:"BRK-QA-001"}, data:{lifecycle:"QA_REVIEW"}}); console.log("restored"); await p.$disconnect(); })'
```

### 6.2  Provider disable (read-only failure mode)

Disable FP-TWELVE for 60 seconds:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); await p.feedProvider.update({where:{id:"FP-TWELVE"}, data:{enabled:false, state:"DISABLED"}}); console.log("disabled"); await p.$disconnect(); })'
```

Hit the smoke test. Expected: HTTP 503 with `provider.resolve` failing, and
quote/ohlc/symbols steps failing. The CRITICAL assertion: NO step should fall
back to a simulated provider — the error must say "provider not allowed" or
"provider disabled", NOT a green response from a different provider.

Re-enable:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); await p.feedProvider.update({where:{id:"FP-TWELVE"}, data:{enabled:true, state:"HEALTHY"}}); console.log("enabled"); await p.$disconnect(); })'
```

Confirm smoke test returns 200 again.

### 6.3  Orphan binding check

There must be exactly ONE active binding for the QA tenant, pointing at
FP-TWELVE:

```bash
npx tsx scripts/list-prod-bindings.ts | jq '[.[] | select(.tenant=="BRK-QA-001")]'
```

If you see more than one row (e.g. an old FP-MT5 or FP-IQF binding leftover
from earlier testing), delete the orphan:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); const r = await p.tenantFeedBinding.deleteMany({where:{tenantId:"BRK-QA-001", providerId:{not:"FP-TWELVE"}}}); console.log("deleted:", r.count); await p.$disconnect(); })'
```

### 6.4  Run the twelve-only negative test (sanity)

This is your existing assertion suite. It simulates a prod environment locally
and asserts the hard locks fire:

```bash
cd aeronex-api
npx tsx scripts/twelve-only-negative-test.ts
```

Expected: every assertion line ends with `PASS`. If any FAIL, do not proceed
to onboarding real tenants — there's a regression in the lock layer.

### 6.5  Document the operator playbook

Pin in your password manager or ops vault:

- The three QA email/password pairs (and TOTP seeds).
- The `INTERNAL_SMOKE_TEST_TOKEN` value.
- The "suspend QA tenant" one-liner from 6.1.
- The "disable FP-TWELVE" one-liner from 6.2.
- The Twelve Data API key + dashboard login.
- The Neon prod connection string.
- The Vercel project URL.

### Exit Criterion — Gate 6

- Tenant suspend blocks BROKER + CLIENT logins.
- Provider disable fails the smoke test closed, with NO fallback to simulated.
- No orphan bindings on BRK-QA-001.
- `twelve-only-negative-test.ts` passes.

---

## Post-Gates Checklist

When all six gates are green, you are operationally cleared to:

1. Run extended portal smoke flows: place 5–10 round-trips across EURUSD,
   GBPUSD, XAUUSD; close all; reconcile P&L.
2. Optionally schedule the smoke test via GitHub Actions cron or Vercel Cron
   (every 5 min during market hours) so you get early warning of feed outages.
3. Begin onboarding your first paying tenant — repeat steps 2.3–2.5 with a new
   tenant ID (e.g. `BRK-CUST-001`, `lifecycle=ACTIVE`) and new user envs.

## Rollback Quick Reference

| Scenario                             | Single-command remediation                                                                                                            |
|--------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------|
| Feed gone bad mid-trade              | Disable FP-TWELVE (6.2). The order engine refuses new orders on stale quotes; close-only mode persists for existing positions.        |
| QA tenant compromised                | Suspend QA tenant (6.1). All BROKER/CLIENT sessions blocked.                                                                          |
| Wrong code deployed                  | `vercel rollback` to the previous prod deployment.                                                                                    |
| Smoke test cron alerting             | Hit `/api/internal/smoke-test` manually; inspect failing step; flip provider state if needed; rerun.                                  |
| Total feed vendor outage             | Accept downtime — there is no fallback by design. Communicate to QA users; flip QA tenant `SUSPENDED` until Twelve Data is restored.  |

---

## File index referenced by this doc

| Path                                                  | Role                                                                                |
|-------------------------------------------------------|-------------------------------------------------------------------------------------|
| `scripts/qa-tenant-bootstrap.ts`                      | Creates BRK-QA-001 tenant + binding + optional users.                               |
| `scripts/list-prod-bindings.ts`                       | Lists all PROD-scoped tenant feed bindings.                                         |
| `scripts/release-invariants.ts`                       | Dumps SystemConfig + Zerith tenant snapshot.                                         |
| `scripts/twelve-only-negative-test.ts`                | Asserts hard-lock behaviour in a simulated prod env.                                |
| `src/app/api/internal/smoke-test/route.ts`            | Bearer-gated 5-step pipeline check.                                                 |
| `src/lib/runtime-mode.ts`                             | `isProdStrict()` + `isProviderAllowedInProd()`.                                     |
| `src/lib/market-data/runtime.ts`                      | Adapter registry + `resolveConfiguredMarketDataRuntime()`.                          |
| `docs/PROD_QA_CUTOVER.md`                             | Companion narrative doc — read alongside this file.                                 |

---

*Maintained: this file should be updated whenever a new gate, env var, or
diagnostic script is added. Date and signature any out-of-cycle edits.*
