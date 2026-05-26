# Production Cutover & QA Runbook — single-feed model

This runbook walks you from "Twelve Data API key in hand" to "all four portals
verified end-to-end against the live prod feed." It uses a dedicated QA tenant
inside the prod database so you can test every flow without touching customer
data.

The whole stack runs on **one Twelve Data API key**. Quotes, OHLC chart
candles, symbol search, and trade-execution pricing all resolve through the
same per-tenant feed binding — there is no separate key, separate URL, or
separate provider for chart vs. quote vs. order.

## Architecture recap (what's already wired)

```
Twelve Data REST  ───►  TwelveDataMarketDataAdapter
                          │
                          ▼
              resolveConfiguredMarketDataRuntime()
              (tenant feed binding → adapter selection)
                          │
            ┌─────────────┼──────────────┬──────────────────┐
            ▼             ▼              ▼                  ▼
       /api/quotes   /api/ohlc      /api/symbols      Quote table (prisma)
            │             │              │                  │
            │             │              │                  ▼
       BrokerOS       Chart in       InfraOS         Order engine
       Client TT      Client TT      symbol picker   (mark price, SL/TP)
            │
            ▼
       /api/quotes/stream  (SSE, 1-5 Hz live ticks)
```

Single binding = single source of truth for everything the four portals do.

## 0. Prerequisites

Before starting, confirm:

- A working **Twelve Data API key** with the `Grow` plan or higher (8 req/min
  free tier is not sufficient for multi-tenant SaaS).
- **Neon prod database URL** in hand.
- **Vercel project** for `aeronex-api` (+ the three portals) deployed with
  `NODE_ENV=production` and a non-localhost `NEXTAUTH_URL` (so `isProdStrict()`
  evaluates to `true` and the HARD LOCK is active).
- Operator access to:
  - Vercel dashboard (to set env vars)
  - Prisma migrations (`npx prisma db push` / `npx prisma migrate deploy`)
  - InfraOS UI in prod (to bind feeds + flip switches)

## 1. Set Vercel environment variables

In Vercel dashboard → `aeronex-api` project → Settings → Environment Variables.
Apply to **Production + Preview** scopes:

| Name | Value | Notes |
|---|---|---|
| `TWELVE_DATA_API_KEY` | your Twelve Data key | Single key, powers every portal |
| `INTERNAL_SMOKE_TEST_TOKEN` | `openssl rand -hex 32` output | Long random string. Used to gate `/api/internal/smoke-test`. |
| `AERONEX_APEX_DOMAIN` | e.g. `aeronex.com` | Used by the QA bootstrap to build `qa.aeronex.com` |
| `TWELVE_FEED_PROVIDER_ID` | `FP-TWELVE` (default) | Override only if your prod FeedProvider row has a different id |

Generate the smoke-test token now and keep it in your password manager — you
will need it in steps 4 and 7.

## 2. Confirm or create the `FP-TWELVE` FeedProvider row

The QA bootstrap **will not** create the Twelve Data FeedProvider for you — it
refuses to bind if the row is missing, on purpose, so you decide deliberately
where the prod credential lives.

Two options to insert the row:

**Option A — via InfraOS UI (recommended):**

1. Sign into InfraOS as a `PROVIDER_ADMIN`.
2. Feed Bridge → Add Provider.
3. Fill in:
   - `id`: `FP-TWELVE`
   - `name`: `Twelve Data (PROD)`
   - `providerKey`: `twelve-data`
   - `credentialSecret`: paste your Twelve Data API key (it will be AES-256-GCM
     encrypted at rest)
   - `Enabled`: ✔
   - `Mode`: `PRIMARY`
   - `state`: `RUNNING` (or let the next health check set it)
4. Save.

**Option B — direct SQL (one-shot, only if InfraOS isn't reachable):**

```sql
INSERT INTO "FeedProvider"
  (id, name, "providerKey", "credentialRef", "credentialSecret", enabled, mode, state, latency_ms, uptime_pct, tick_delay_ms, symbols, quality_score, capability_flags)
VALUES
  ('FP-TWELVE', 'Twelve Data (PROD)', 'twelve-data', 'env:TWELVE_DATA_API_KEY', NULL, true, 'PRIMARY', 'RUNNING', 0, 0, 0, 0, 0,
   '{"quotes": true, "ohlc": true, "symbolLookup": true, "healthCheck": true, "streaming": false}'::jsonb);
```

If you use Option B, the credential lives only in the Vercel env var (no DB
copy), which is the safer pattern for prod.

## 3. Bootstrap the QA tenant in prod

From the `aeronex-api` repo, against the **prod** database, dry-run first:

```bash
DATABASE_URL='<prod-neon-url>' \
AERONEX_APEX_DOMAIN='aeronex.com' \
TWELVE_FEED_PROVIDER_ID='FP-TWELVE' \
npx ts-node scripts/qa-tenant-bootstrap.ts --dry-run
```

Confirm the JSON log shows `op=tenant.upsert.dry-run` and `op=feed.bind.dry-run`
for `BRK-QA-001`. Then re-run without `--dry-run`:

```bash
DATABASE_URL='<prod-neon-url>' \
AERONEX_APEX_DOMAIN='aeronex.com' \
TWELVE_FEED_PROVIDER_ID='FP-TWELVE' \
npx ts-node scripts/qa-tenant-bootstrap.ts
```

You now have:
- Tenant `BRK-QA-001` in prod, `lifecycle=QA_REVIEW`, `environment=PROD`
- `TenantFeedBinding` row binding it to `FP-TWELVE` for `PROD`
- `TenantLPBinding` row to `LP-01` (demo LP)
- **No users yet.**

## 4. Create the QA users (one per realm)

You decide the emails (use a domain you control, e.g.
`qa-admin@yourcompany.com`) and the passwords (≥12 chars each). Put each
password into your secrets manager — they appear in logs **once**, at creation
time, alongside the TOTP secret you'll enroll into Google Authenticator / 1Password.

```bash
DATABASE_URL='<prod-neon-url>' \
QA_BOOTSTRAP_USERS=1 \
QA_ADMIN_EMAIL='qa-admin@yourcompany.com'   QA_ADMIN_PASSWORD='<strong-pw-1>' \
QA_BROKER_EMAIL='qa-broker@yourcompany.com' QA_BROKER_PASSWORD='<strong-pw-2>' \
QA_CLIENT_EMAIL='qa-client@yourcompany.com' QA_CLIENT_PASSWORD='<strong-pw-3>' \
npx ts-node scripts/qa-tenant-bootstrap.ts
```

For each user the script logs a line like:

```
{"level":"info","op":"user.create","email":"qa-admin@...","realm":"INFRAOS","totpSecret":"JBSWY3DPEHPK3PXP..."}
```

Copy each `totpSecret` into your authenticator app immediately — re-runs of
the script rotate the secret, so the value in this single log line is your
one chance to enroll without resetting.

## 5. Verify Twelve Data flows end-to-end (curl)

The market-data smoke test exercises every step the chart and trading panels
go through, with no UI in the way. Replace the URL with your real prod host:

```bash
TOKEN='<INTERNAL_SMOKE_TEST_TOKEN value>'
curl -s -H "Authorization: Bearer $TOKEN" \
  'https://api.aeronex.com/api/internal/smoke-test?tenantId=BRK-QA-001' \
  | jq .
```

Expected response (200 OK):

```json
{
  "ok": true,
  "tenantId": "BRK-QA-001",
  "overallDurationMs": 850,
  "timestamp": "2026-05-26T...",
  "steps": [
    { "step": "db.ping", "ok": true, "durationMs": 21 },
    { "step": "provider.resolve", "ok": true,
      "detail": { "providerKey": "twelve-data", "providerId": "FP-TWELVE", "hasCredential": true, "strictProd": true }
    },
    { "step": "market.quote.EURUSD", "ok": true,
      "detail": { "symbol": "EURUSD", "bid": 1.0874, "ask": 1.0875, "providerKey": "twelve-data", "freshness": "fresh" }
    },
    { "step": "market.ohlc.EURUSD.1m", "ok": true,
      "detail": { "barCount": 10, "providerKey": "twelve-data", "freshness": "fresh" }
    },
    { "step": "market.symbols.lookup.EUR", "ok": true,
      "detail": { "resultCount": 5, "sample": ["EURUSD", "EURGBP", "EURJPY", "EURCHF", "EURAUD"] }
    }
  ]
}
```

If any step is `ok: false`, the response is 503 and the failing step's `error`
field tells you what's wrong. Common failures:

| Symptom | Likely cause | Fix |
|---|---|---|
| `provider.resolve` fails with `no-binding` | QA tenant not bound to FP-TWELVE | Re-run step 3 |
| `provider.resolve` fails with `credential-missing` | TWELVE_DATA_API_KEY not set in Vercel | Add env var, redeploy |
| `market.quote.EURUSD` fails with 4xx from Twelve | Wrong key or rate-limited | Check Twelve Data dashboard |
| `market.ohlc` returns 0 bars | Twelve Data symbol mismatch | Check symbol alias mapping |

## 6. Verify each portal's UI as the QA user

Open the four portals in separate browser windows. Sign in with the QA users
created in step 4 — TOTP first, then the password.

### 6.1 InfraOS (`infraos.aeronex.com` or your domain)

Sign in as `qa-admin@yourcompany.com` → TOTP → land on InfraOS dashboard.

- Feed Bridge page → `FP-TWELVE` row shows `state=RUNNING`, `mode=PRIMARY`.
- Tenant directory → confirm `BRK-QA-001` appears with `lifecycle=QA_REVIEW`.
- Click into `BRK-QA-001` → Feed Bindings → confirm Twelve Data is bound,
  `isDefault=true`, `isActive=true`.
- Try the per-binding **connection test** button → expect green "live data
  observed" within a few seconds.

### 6.2 BrokerOS (`broker.aeronex.com` or your domain)

Sign in as `qa-broker@yourcompany.com` → TOTP → BrokerOS dashboard for `BRK-QA-001`.

- Clients page → confirm you can create a test client + account.
- Market-watch widget → live EURUSD/XAUUSD/BTCUSD prices ticking every 1-2s.
- Open an order on the test client → confirm price snapshot taken from the
  feed (the `marketPrice` in the order request must equal the latest quote ±
  spread tolerance).
- Modify SL/TP → confirm the risk engine accepts.
- Close the order → confirm realized P&L lands in the account ledger.

### 6.3 Client Terminal (`trade.aeronex.com` or your domain)

Sign in as `qa-client@yourcompany.com` → TOTP → Client Terminal.

- Watchlist shows ticking quotes.
- Open the EURUSD chart at `1m`, `5m`, `1h`, `1d` → bars render correctly,
  current bar updates as ticks arrive (SSE stream).
- Place a market BUY 0.01 lot → fill at current ask, position visible.
- Place a limit SELL 1 pip above market → confirm pending.
- Place a stop-loss + take-profit on the open position → confirm visible.
- Close the position → confirm P&L matches `(close_price - open_price) ×
  contract_size × pip_value` to within rounding.

### 6.4 aeronex-api (substrate)

You've effectively tested it in steps 5 + 6.1-6.3, but for completeness:

```bash
curl https://api.aeronex.com/api/health | jq .
curl 'https://api.aeronex.com/api/quotes?tenantId=BRK-QA-001&symbols=EURUSD,XAUUSD' \
  -H 'Cookie: <your QA broker session cookie>' | jq .
```

## 7. Schedule the smoke test to run automatically (optional)

Add to `vercel.json` (top-level `crons` array):

```json
{
  "crons": [
    { "path": "/api/internal/smoke-test?tenantId=BRK-QA-001", "schedule": "*/15 * * * *" }
  ]
}
```

Vercel's cron does not let you set custom headers, so for cron usage either:

- **Switch the smoke route to accept the token as a query param** (small code
  change; tradeoff is the token appears in Vercel logs), **or**
- **Skip the cron and run the curl from a self-hosted scheduler** (GitHub
  Actions on a schedule, a cron on the Windows host you keep running, etc.)
  with the Bearer header — this is the recommended path.

GitHub Actions example:

```yaml
# .github/workflows/prod-smoke.yml
on:
  schedule:
    - cron: '*/15 * * * *'
jobs:
  smoke:
    runs-on: ubuntu-latest
    steps:
      - name: probe
        env:
          TOKEN: ${{ secrets.INTERNAL_SMOKE_TEST_TOKEN }}
        run: |
          curl -fsSL -H "Authorization: Bearer $TOKEN" \
            'https://api.aeronex.com/api/internal/smoke-test?tenantId=BRK-QA-001' | jq .
```

`curl -f` causes a non-2xx to fail the job, so GitHub Actions paged-alert
integrations (Slack, email) will pick up failures without extra glue.

## 8. Kill switches

If anything goes wrong during QA testing and you need to stop the QA tenant
from making any further requests against the prod feed:

```sql
UPDATE "Tenant" SET lifecycle='SUSPENDED' WHERE id='BRK-QA-001';
```

The auth realms respect `lifecycle=SUSPENDED` and will block sign-in across
all three portal realms. To re-enable:

```sql
UPDATE "Tenant" SET lifecycle='QA_REVIEW' WHERE id='BRK-QA-001';
```

To kill the entire Twelve Data binding (returns terminals to a "no feed"
state across **every** tenant):

```sql
UPDATE "FeedProvider" SET enabled=false WHERE id='FP-TWELVE';
```

Be careful with the last one — it stops quotes for every tenant, not just QA.

## 9. Moving from QA to first paying tenant

Once QA passes for one full week (~10080 minutes of cron smoke + a deliberate
session of UI exercising all four portals):

1. Onboard the real tenant via InfraOS (`Tenant → Add`).
2. In `Tenant → Feed Bindings`, bind it to `FP-TWELVE` with `isDefault=true`.
3. Use the InfraOS connection test to confirm live data.
4. Invite the broker admin user from `Users → Invite`.

The real tenant uses the exact same code path as QA. If QA works, they work.

## File index

- `prisma/seed.ts` — dev seed (insecure defaults, blocked in prod).
- `scripts/launch-grade-tenants-bootstrap.ts` — prod-safe launch tenant
  provisioning for the 5 main brokers.
- `scripts/qa-tenant-bootstrap.ts` — this runbook's bootstrap (QA tenant +
  optional QA users).
- `src/app/api/internal/smoke-test/route.ts` — Bearer-token-gated end-to-end
  market-data check.
- `src/lib/market-data/runtime.ts` — `resolveConfiguredMarketDataRuntime()` +
  HARD LOCK enforcing Twelve-only in strict prod.
- `src/lib/market-data/service.ts` — `getCanonicalQuotes` / `getCanonicalOHLC`
  / `getCanonicalSymbolResolutions` — what every consumer route calls.
- `src/lib/runtime-mode.ts` — `isProdStrict()` + the per-provider production
  allow-list.

## Roll-forward notes

- The MT5 Connector and IQFeed adapters are wired in code but disabled in DB.
  Their SystemConfig switches (`mt5_connector_prod_eligible`,
  `iqfeed_prod_eligible`) default to `false`. The runtime registry refuses to
  serve quotes from them even if a tenant is bound, until those switches flip.
- FastForex is also wired in code; activate it as a BACKUP if/when you need
  FX-only redundancy. Today's recommended posture is **Twelve Data only**.
