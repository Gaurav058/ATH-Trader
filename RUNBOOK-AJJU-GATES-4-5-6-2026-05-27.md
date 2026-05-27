# AeroNex Prod QA Cutover — Gates 4, 5, 6 Acceptance Runbooks

**Author:** AJJU (QA Release Engineer)  
**Date:** 2026-05-27  
**Audience:** Gaurav (operator), AJ/GS (on review)  
**Scope:** Three acceptance gates running after local commit `4411955` is deployed to prod (cache + credit-budget + smoke-test fixes, symbol aliases).

> **Prerequisite**: Gates 1–3 must be green. Smoke test returns HTTP 200, all 5 steps `ok: true`, `freshness: HEALTHY` on EURUSD quote + OHLC.

---

## Overview

| Gate | Purpose | Duration | PASS = | FAIL = |
|------|---------|----------|--------|--------|
| **4** | Feed pipeline live end-to-end (Market Watch, chart, SSE, symbol resolution) | 10–15 min | All symbols stream fresh; OHLC bars < 2 min old; hz=0.2 cadence confirmed | Any symbol shows stale/expired; chart has gaps; SSE not streaming |
| **5** | Trade execution sanity (BUY → fill → P&L → close on BRK-1001 live tenant) | 15–20 min | Round-trip completes; fill price reasonable; P&L consistent across all portals | Order fails with quote error; fill price > 1 pip off live quote |
| **6** | Failure-mode safety net (revoke key, observe graceful degradation, restore) | 15–20 min | No synthetic/fallback quotes appear; UI shows expired badges; recovery in < 60 s | Any portal shows quotes after key revocation; crash on degradation |

---

# Gate 4 — Feed Pipeline Sanity

**Goal:** confirm Market Watch + chart + SSE stream + OHLC all return live, fresh data from Twelve Data. Verify the symbol alias script ran (USOIL and XAUUSD were failing pre-alias).

## 4.1 Pre-flight: smoke test confirms freshness

```bash
TOKEN=<paste INTERNAL_SMOKE_TEST_TOKEN from Gate 1>
APEX=aeronexsoftsolutions.com

curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test" | jq '.steps[] | {name, ok, detail.freshness, detail.providerKey}'
```

Expected output: 5 steps, each with `ok: true`. Freshness values on steps 3 + 4 should be `HEALTHY` (not `STALE`, `EXPIRED`, or `FALLBACK`). ProviderKey must be `"twelve-data"` on all steps.

**If not green:** do not proceed. Investigate the failing step's `error` field. Common causes:
- Step 2 (provider resolve) fails → `FP-TWELVE` disabled or `TWELVE_DATA_API_KEY` wrong
- Step 3–4 (quotes) fail → Twelve Data quota exhausted or network issue
- Bounce the Vercel build: `vercel --prod`

## 4.2 Broker portal: Market Watch live updates

1. Open `https://brokermy.rahmahbox.com/toyota/login`
2. Log in as `gsforspotify05@gmail.com` (BROKER_ADMIN, password in your vault)
3. Navigate to **Market Watch** (or equivalent dashboard with live symbols)
4. Confirm the following symbols are visible and updating live every 5 seconds:
   - **EURUSD** (forex base pair)
   - **GBPUSD** (forex, tests symbol coverage)
   - **XAUUSD** (gold, was broken pre-alias — should now resolve)
   - **USOIL** (WTI crude, was broken pre-alias — should now resolve)
   - **BTCUSD** (crypto, tests asset class)

5. For each symbol, record the current **bid/ask spread**. Wait 30 seconds, refresh. Confirm **bid and ask both changed** (not frozen).
6. Open **DevTools → Network tab**. Look for a request to `/api/quotes/stream`. Confirm:
   - Content-Type is `text/event-stream`
   - It remains open (not closing/re-opening every few seconds)
   - Traffic appears every ~5 seconds (hz=0.2 means 1 event per 5 seconds, +/- drift)

**FAIL recovery:** If any symbol shows "not found" or error badge:
- Verify the symbol alias script ran: `npx tsx scripts/set-fp-twelve-symbol-aliases.ts --check | grep -A2 'XAUUSD\|USOIL'`
- If output shows `[skipped]`, the DB already has the aliases (OK). If it shows changes to apply, run without `--check`: `npx tsx scripts/set-fp-twelve-symbol-aliases.ts`
- Redeploy: `vercel --prod` in `aeronex-api`
- Wait 30 s, refresh broker portal

## 4.3 Chart candlestick freshness

1. From Market Watch, click **EURUSD → Open Chart** (or navigate to a chart view)
2. Set timeframe to **1 minute bars**
3. Confirm:
   - Bars build left-to-right (newest on the right)
   - No gaps between consecutive candles
   - Rightmost (current) bar updates as you watch (wick grows/shrinks live with each tick)

4. Verify the timestamp of the rightmost candle: should be the current minute (or immediately prior minute). If it's more than 2 minutes old, the OHLC freshness threshold may be stale.

5. Repeat for **XAUUSD** and **BTCUSD**. Crypto may show a 1-minute delay (Twelve Data free tier); that is acceptable.

**FAIL recovery:** If bars show no updates or are > 3 min old:
- Check DB stale-after config: `npx tsx -e 'import("@prisma/client").then(async({PrismaClient}) => { const p = new PrismaClient(); const r = await p.feedProvider.findUnique({where:{id:"FP-TWELVE"}, select:{runtimeConfig:true}}); console.log(JSON.stringify(r.runtimeConfig, null, 2)); await p.$disconnect(); })'`
- Look for key `staleAfterMs`. Should be `90000` (90 seconds, set 2026-05-26 for Twelve Data basic tier). If it's `15000` or less, bars will look stale because Twelve Data's minute-aligned timestamps lag 60–90 s.
- Confirm the fix commit (commit `600e1fc`) is deployed: `vercel ls --prod | head -1` should show a deployment built after 2026-05-26T12:00:00 UTC.

## 4.4 Client portal: same symbols streaming

1. Open a **second browser tab or private window** (keep broker logged in)
2. Navigate to `https://app.rahmahbox.com/clientportal/login`
3. Log in as `athbusinesslive+rahmahbox-phasec@gmail.com` (TRADER, Phase C-Test account, password in your vault)
4. Navigate to the client **Market Watch** or **Dashboard** that shows live quotes
5. Confirm **all 5 symbols (EURUSD, GBPUSD, XAUUSD, USOIL, BTCUSD) update in sync** with the broker portal (within ±1 tick, <1 second drift is normal)
6. The SSE stream is **shared** — both portals pull from the same API endpoint, so latency should be identical

## 4.5 Credit budget is healthy

In Vercel dashboard, tail the `aeronex-api` prod logs:

```bash
vercel logs --prod -f | grep -i credit
```

You should see lines like `[credit-budget] twelve-data: 45/800 credits used (5.6%), ok=true`.

Record the credit count. Open a new tab with both Market Watch + a chart for 5 minutes (simulating a trader session). Re-run the grep. The count should increase by **no more than ~60 credits** for 5 minutes of activity (target: 12 credits/min at hz=0.2 with 30 s cache).

If credit usage spikes past 300 in the first 10 minutes, the cache is leaking. **STOP testing and investigate before proceeding to Gate 5.** Likely cause: cache TTL too short or not being hit. Contact AJ/GS.

**PASS Criterion — Gate 4:**
- Smoke test HTTP 200, all 5 steps green, freshness=HEALTHY
- All 5 symbols (EURUSD, GBPUSD, XAUUSD, USOIL, BTCUSD) appear and update live in both broker + client portals
- Market Watch shows fresh bid/ask every 5 seconds
- Charts show bars updated within 2 minutes (allow 1-min lag for crypto)
- SSE stream confirmed open with 5-second event cadence
- Credit usage < 200 for a full 5-minute session with 5 symbols

---

# Gate 5 — Trade Execution Sanity

**Goal:** end-to-end BUY → FILL → P&L → CLOSE round-trip on the live BRK-1001 tenant. Verify the order engine reads the fresh quote stream and updates positions across all three portals.

## 5.1 Pre-condition: account balance check

Still logged in as `athbusinesslive+rahmahbox-phasec@gmail.com` on the **client portal**.

1. Navigate to **Account** or **Portfolio → Overview**
2. Record the current **Account Balance** and **Equity** (should be non-zero; this is the Phase C test account Gaurav set up)
3. If balance is zero or very low (< $1000 paper), you cannot place a meaningful trade. Contact Gaurav to top up the account via the broker portal admin section. Typical setup: $100,000 starting balance.

## 5.2 Place a market order (BUY)

1. Open the **trading panel** (buy/sell widget, usually left or bottom of dashboard)
2. **Symbol:** EURUSD
3. **Order Type:** Market
4. **Side:** BUY
5. **Lots / Volume:** `0.01` (one micro lot, ~1000 units of EURUSD)
6. **Submit**

Expected behavior:
- Order executes instantly (Market order)
- Position appears in **Open Positions** with:
  - Entry Price ≈ current ask (from live quote stream)
  - Direction: LONG
  - Volume: 0.01
  - Floating P&L starts calculating

Record the **order ID**, **fill price**, and **exact timestamp** from the order confirmation.

**FAIL recovery:** If order is rejected:
- Error `"quote stale"` or `"quote expired"` → Gate 4 feed issue. Do not proceed.
- Error `"insufficient balance"` → top up account balance via broker portal
- Error `"trading closed"` or `"market not tradeable"` → EURUSD may not be on your Twelve Data plan (unlikely). Try BTCUSD instead.

## 5.3 Cross-portal visibility: broker sees the position

Without logging out of the client portal (keep it open in this tab), open a **new browser tab or window**.

1. Navigate to `https://brokermy.rahmahbox.com/toyota/login`
2. Log in as `gsforspotify05@gmail.com` (BROKER_ADMIN)
3. Navigate to **Tenants → BRK-1001 → Open Positions** (or Trades view)
4. Confirm the **EURUSD 0.01 BUY position** appears with:
   - The same entry price as the client saw
   - The same order ID
   - Status: OPEN or ACTIVE

5. Navigate to **Tenants → BRK-1001 → Trade History** (or Order History)
6. Confirm the **market order** appears with:
   - Symbol: EURUSD
   - Size: 0.01
   - Fill Price: matches the client's entry price
   - Status: FILLED

**FAIL recovery:** If the position does not appear:
- Broker portal may be caching old data. Hard-refresh: `Ctrl+Shift+R` (or `Cmd+Shift+R` on Mac)
- Check the live logs in Vercel: `vercel logs --prod | grep "trade\|order"` and look for any errors
- If the position still doesn't appear in the broker view, there's a data sync issue between client execution and broker read. File a ticket and **do not proceed to Gate 6**.

## 5.4 P&L update as price ticks

Back in the **client portal tab**, watch the **Floating P&L** field under the position. It should update every 5 seconds as the EURUSD bid/ask ticks (from the SSE stream).

Wait **30 seconds**. The price has likely moved. Your floating P&L should be non-zero (either gain or loss depending on direction). If it remains exactly zero after 30 seconds, the position is not receiving quote updates. This is a critical failure — stop and escalate.

## 5.5 Close the position (market order)

1. In the **client portal**, locate the open EURUSD 0.01 BUY position
2. Click **Close** (or right-click → Close Position)
3. Confirm the close order:
   - Symbol: EURUSD
   - Size: 0.01
   - Direction: SELL (opposite of entry)
   - Type: Market
   - Submit

Expected behavior:
- Position closes instantly
- Position **disappears** from Open Positions (or moves to Trade History)
- **Realized P&L** is recorded and visible in closed trades
- Account Balance is updated: `New Balance = Old Balance + Realized P&L`

Record the **close price**, **P&L amount**, and **order ID**.

## 5.6 P&L validation

Calculate expected P&L (verify the math is consistent):

```
Realized P&L = (Close Price - Entry Price) × Volume × 10 (for EURUSD, assuming USD account)
               = (Close Price - Entry Price) × 0.01 × 100,000 units
```

For example, if you BUY at 1.0950 and CLOSE at 1.0955:
- P&L = (1.0955 - 1.0950) × 0.01 × 100,000 = 0.0005 × 0.01 × 100,000 = $50 gain

**Verify in the portal:** The realized P&L shown should match (or be very close; rounding to 2 decimal places is normal).

## 5.7 Broker sees the close

Back in the **broker portal tab**, refresh **Trade History** for BRK-1001.

Confirm the **close order** appears:
- Symbol: EURUSD
- Size: 0.01 (sell / close)
- Fill Price: matches the client's close price
- Status: FILLED
- Realized P&L: matches the client's P&L amount

**PASS Criterion — Gate 5:**
- Market BUY order placed, filled at a reasonable price (within 2 pips of live quote)
- Position visible in client + broker portals with matching entry price
- Floating P&L updates every 5 seconds as quote ticks
- Position closed with a market SELL order
- Realized P&L recorded and consistent across all portals
- Broker trade history matches client execution

---

# Gate 6 — Failure-Mode Safety Net

**Goal:** prove the system fails **closed**, not **open**. When Twelve Data key is revoked, the feed is disabled, or a tenant is suspended, bad states must be prevented (no synthetic quotes, no stale data masquerading as fresh, no order fills on dead quotes).

## 6.1 Baseline: confirm feed is healthy

Run the smoke test one more time:

```bash
TOKEN=<paste INTERNAL_SMOKE_TEST_TOKEN>
APEX=aeronexsoftsolutions.com

curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test" | jq '.steps[] | {name, ok, detail.freshness}'
```

All 5 steps must be `ok: true`, freshness `HEALTHY`. Record the output as baseline.

## 6.2 Revoke the API key (simulate feed unavailability)

You will temporarily break the feed. Schedule this for a quiet window. Do **not** run this during user testing.

1. **Copy the real `TWELVE_DATA_API_KEY` to your password manager now.** (Vercel CLI `env pull` has a known bug that strips keys with special chars. Get it from the Vercel dashboard if you don't have it.)

2. Navigate to **Vercel → aeronex-api → Settings → Environment Variables → Production**

3. Find `TWELVE_DATA_API_KEY`. **Edit** it. Change the value to:
   ```
   broken-for-gate-6-test-2026-05-27
   ```

4. Save. Vercel will trigger a redeploy automatically. Wait ~30 seconds for the new build to go live.

5. In your terminal, verify the broken key is deployed:
   ```bash
   vercel ls --prod | head -1
   ```
   (Note the deployment SHA; the new build should have started in the last minute.)

## 6.3 Observe graceful degradation (no fallback, no synthetic data)

With the broken key deployed, hit the smoke test:

```bash
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test" | jq '.'
```

Expected: HTTP 200 with `ok: false`. The response should include:

- Step 2 (provider resolve): `ok: true` (the provider still exists in the DB)
- Step 3–5 (market data calls): `ok: false` with an error like:
  ```
  "error": "provider_disabled_or_unavailable"
  ```
  OR a Twelve Data API error (401 Unauthorized, 403 Invalid Key, etc.)

**CRITICAL:** No step should have `freshness: "FALLBACK"` or `freshness: "SIMULATED"`. The hard-lock in `isProviderAllowedInProd()` must prevent fallback to simulated provider even when the real provider fails.

## 6.4 UI degradation check (broker portal)

1. Navigate to `https://brokermy.rahmahbox.com/toyota/login` (use an incognito window if you're still logged in; no session bleed)
2. Log in as `gsforspotify05@gmail.com`
3. Open **Market Watch**

Expected:
- Symbols still list, but show **expired** or **error** badges (not crashes)
- Bid/ask cells show empty, dashes, or error icons
- SSE stream may be open but not receiving data, or returns error events
- **No synthetic data appears.** If you see quotes like 1.0800/1.0810 updating, that's fallback — FAIL this gate.

4. Try to **place an order**. Expected: order is rejected with error like:
   ```
   "Trading paused: no live quote available"
   OR
   "Feed unavailable. Trading disabled."
   ```
   Do **not** place the order. Just confirm the error appears.

**FAIL recovery:** If any symbol shows live quotes or a fallback provider:
- Check `/src/lib/runtime-mode.ts`: line 20 defines `TWELVE_ONLY_PROVIDER_KEY = "twelve-data"`.
- Check `/src/lib/market-data/runtime.ts`: function `isProviderAllowedInProd()` must return false for any provider except `twelve-data`.
- If these checks pass and fallback is still happening, there's a regression. Do NOT proceed to onboarding real tenants. File CRITICAL ticket.

## 6.5 Restore the API key

1. Go back to **Vercel → aeronex-api → Settings → Environment Variables → Production**
2. Edit `TWELVE_DATA_API_KEY`. Restore the **real value** (paste from your password manager)
3. Save. Vercel redeploys.
4. Wait ~30 seconds.

## 6.6 Verify recovery

Hit the smoke test again:

```bash
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test" | jq '.steps[] | {name, ok, detail.freshness}'
```

Expected: All 5 steps return `ok: true`, freshness `HEALTHY` (matching the baseline from 6.1).

Confirm broker portal shows live quotes again (hard-refresh if needed).

## 6.7 Tenant suspension kill switch (optional drill)

If time permits, validate that suspending the QA tenant blocks login. This ensures a compromised or stuck tenant can be locked down instantly:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); await p.tenant.update({where:{id:"BRK-1001"}, data:{lifecycle:"SUSPENDED"}}); console.log("BRK-1001 suspended"); await p.$disconnect(); })'
```

Try to log in as the broker user: expected 403 or `Tenant suspended` error. Then restore:

```bash
npx tsx -e 'import("@prisma/client").then(async ({PrismaClient}) => { const p = new PrismaClient(); await p.tenant.update({where:{id:"BRK-1001"}, data:{lifecycle:"ONBOARDING"}}); console.log("BRK-1001 restored"); await p.$disconnect(); })'
```

Confirm login works again.

**PASS Criterion — Gate 6:**
- Smoke test fails gracefully (HTTP 200, `ok: false`) when key is broken
- No fallback or simulated provider appears in error state
- Broker portal shows degraded UI (expired badges, no synthetic quotes)
- Order placement is blocked with a clear error
- After key restore, smoke test returns to green within 60 seconds
- Tenant kill switch works: suspend blocks login, restore allows login

---

## Rollback Quick Reference

| Scenario | Recovery |
|----------|----------|
| Gate 4 fails (symbols not resolving) | Run symbol alias script: `npx tsx scripts/set-fp-twelve-symbol-aliases.ts` |
| Gate 5 fails (order rejected, quote stale) | Revisit Gate 4; confirm SSE stream is open and flowing. If not, check `/api/quotes/stream` endpoint in Vercel logs. |
| Gate 5 fails (position doesn't sync to broker) | Hard-refresh broker portal (`Ctrl+Shift+R`). If still missing after 30s, check Vercel logs for DB write errors. |
| Gate 6 fails (synthetic quotes appear after key revoke) | CRITICAL. Do not proceed to launch. Check `isProviderAllowedInProd()` hard-lock in `runtime-mode.ts`. File ticket. |
| Credit usage spikes (> 300 in first 10 min) | STOP. Cache TTL leak suspected. Check `src/lib/market-data/cache.ts` default TTLs. Contact AJ/GS. |
| Quota exhausted (smoke test returns 3000+/800 credits) | Daily reset is 00:00 UTC. Wait for midnight, re-run Gates 4–5. Upgrade Twelve Data plan if this repeats. |

---

## File Reference

| File | Role |
|------|------|
| `scripts/set-fp-twelve-symbol-aliases.ts` | Idempotent alias merge for broken symbols (XAUUSD, USOIL, BTCUSD, etc.) |
| `src/lib/market-data/cache.ts` | TTL cache layer (new in commit batch 4411955) |
| `src/lib/market-data/credit-budget.ts` | Daily credit tracking + blocking at 95 % (new) |
| `src/app/api/quotes/stream/route.ts` | SSE endpoint, hz=0.2 default (updated) |
| `src/app/api/internal/smoke-test/route.ts` | 5-step diagnostic, DEFAULT_TENANT_ID=BRK-1001 (updated) |
| `src/lib/runtime-mode.ts` | Hard-lock `isProdStrict()` + `isProviderAllowedInProd()` |
| `/aeronex-broker-terminal/src/components/shell/utility-header.tsx` | Header now shows user.tenant.name + user.name (updated) |

---

## Next Steps (Post-Gates)

When all three gates are green:

1. **Extended smoke run**: Place 5–10 round-trip trades across EURUSD, GBPUSD, XAUUSD; close all; reconcile P&L across portals.
2. **Monitor credit burn** for 24 hours. Should average 100–200 credits/day per concurrent terminal. If > 400, revisit cache TTLs.
3. **Schedule cron check**: Optional — set up a Vercel cron job or GitHub Actions to ping `/api/internal/smoke-test` every 5 minutes during market hours. Get alerts if any step fails.
4. **Begin tenant onboarding**: Repeat Gate 2 steps 2.3–2.5 for the first paying customer tenant. Use `lifecycle=ACTIVE` instead of `QA_REVIEW`.

---

**Status**: Ready for execution post-deploy of commit `4411955`.  
**Approval**: Awaiting Gaurav's signal to run Gates 4–6.
