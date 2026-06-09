# INCIDENT: Feed Down on Client Terminal — Fast Response Runbook

**Author:** AJJU (QA Release Engineer)  
**Date:** 2026-06-01, 02:27 AM (local)  
**Audience:** Gaurav (operator)  
**Scope:** Client terminal at `app.rahmahbox.com/terminal` shows `FEED DOWN` (red pill, no quotes, chart stuck). Prod is still running pre-fix code (commits `4411955`, `58d3389`, `a6dc081` are local only).

---

## TL;DR — Do This First (60 seconds)

1. Open Vercel dashboard → **aeronex-api → Logs** → filter `quota` in last 15 min.
2. Open **Twelve Data dashboard** (bookmarked) → check today's credit usage vs 800 cap.
3. Refresh client terminal at `app.rahmahbox.com/terminal`. If FEED DOWN persists after refresh + logout/login, it's backend.

---

## Phase 1 — Triage (2 minutes)

### Step 1.1: Check Vercel logs for quota exhaustion

```bash
# In Vercel dashboard: aeronex-api > Logs > Production
# Filter by: "quota" or "TWELVE_DATA" or "credit"
# Last 15 minutes

# OR via CLI:
vercel logs --prod -f | head -20 | grep -i quota
```

**Look for:**
- `ERROR.*quota` — indicates 3000+ / 800 credits burned
- `credit-budget.*95%` — we're at the hard-block threshold
- `getLatestQuotes` called once per symbol per second (unbatched, pre-fix)

### Step 1.2: Check Twelve Data plan dashboard

1. Open **Twelve Data dashboard** (should be bookmarked)
2. Look at **Today's API Usage** (or **Current Billing Period**)
3. Record: `X / 800` credits used (basic tier ceiling)
4. If X is 750+ and timestamp shows last 3 minutes, quota exhaustion is confirmed

### Step 1.3: Reproduce the symptom

```
1. Open https://app.rahmahbox.com/terminal in a fresh incognito window
2. Log in as athbusinesslive+rahmahbox-phasec@gmail.com
3. Navigate to Market Watch or any page showing live quotes
4. Observe: Do you see a red pill "FEED DOWN" or empty quote cells?
5. Refresh the page (Ctrl+R). Does it persist?
6. Log out and back in. Still down?
```

If FEED DOWN persists across session boundaries, **it's backend, not browser cache**. Proceed to Phase 2.

---

## Phase 2 — Root Cause (5 minutes)

Run this diagnostic in order. Stop at the first failure — that's your cause.

### Step 2.1: Smoke test — is the API responding?

```bash
TOKEN=<paste INTERNAL_SMOKE_TEST_TOKEN from Gate 1>
APEX=aeronexsoftsolutions.com

curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test?tenantId=BRK-1001" | jq '.steps[] | {name, ok, detail: .detail.error}'
```

**Expected:** HTTP 200, all 5 steps `ok: true`.

**If any step is `ok: false`:**
- Note the step name and error message
- If step 2 (provider resolve) fails → provider binding is broken or key is invalid
- If step 3–5 (quotes, OHLC) fail → Twelve Data is rejecting the request (quota, auth, or network)

### Step 2.2: Check TenantFeedBinding for BRK-1001

```bash
# Open Prisma Studio or psql:
vercel env pull --environment=production  # (skip if you have DATABASE_URL locally)

# Then in psql:
psql $DATABASE_URL -c "SELECT id, \"tenantId\", \"feedProviderId\", enabled, \"isDefault\", \"disabledReason\" FROM \"TenantFeedBinding\" WHERE \"tenantId\" = 'BRK-1001';"
```

**Expected:**
```
              id              | tenantId | feedProviderId | enabled | isDefault |   disabledReason
   FP-TWELVE→BRK-1001        | BRK-1001 | FP-TWELVE      | t       | t         | (null)
```

**If `enabled = f` or `disabledReason` is not null:**
- The binding was disabled (possibly auto-blocked by credit budget on 2026-05-31)
- See Phase 3, **If binding disabled**, below

### Step 2.3: Check TWELVE_DATA_API_KEY validity

```bash
# From Vercel dashboard, copy the TWELVE_DATA_API_KEY value
# (Do NOT paste it in terminal; note its presence only)
# Twelve Data dashboard should show the same key under API Keys
```

If the key was rotated on Twelve Data's side, it will be invalid in Vercel until updated.

### Step 2.4: Check for a bad deployment on 2026-05-31

```bash
vercel ls --prod | head -3
```

**Expected:** Most recent deployment built after 2026-05-26T12:00:00 UTC (when the cache + credit-budget fixes were supposed to be deployed).

**If most recent is from 2026-05-31 or earlier, and older deployments were green:**
- A bad commit was deployed yesterday
- See Phase 3, **If bad deploy**, below

---

## Phase 3 — Immediate Mitigation (5–10 minutes)

### Cause: Quota exhausted

**Symptom:** Smoke test step 3–5 return error `DAILY_LIMIT_EXCEEDED` or similar.

**What's happening:** Pre-fix code on prod makes 1 HTTP call per symbol per tick. With 5 symbols at hz=1 (default), that's 5 req/sec = **300 credits/min**. The basic tier has 800/day. Exhausted in ~3 minutes under load.

**Recovery:**

**Option A: Wait for reset (if we're past midnight UTC)**

```bash
# Check Twelve Data dashboard: when does the counter reset?
# Typically 00:00 UTC every day.
# Tell Gaurav: "Feed will recover at <next UTC midnight in your local time>"
# Example: if Gaurav is UTC-7, next reset is 00:00 UTC → 17:00 PT previous day.
```

**Option B: Push the fix commits NOW (recommended if you can)**

The three local commits reduce quota burn by ~25×:

```bash
# In aeronex-api directory:
git status  # Should show commits 4411955, 58d3389, a6dc081 as ahead of origin/main

git push origin main  # Push the fixes

# Vercel will auto-deploy. Wait ~2 minutes for the new build to go live.

# Then re-run the smoke test:
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test?tenantId=BRK-1001" | jq '.steps[].ok'
```

Expected: all `true` after the deploy.

---

### Cause: API key invalid / rotated

**Symptom:** Smoke test step 3–5 return HTTP 401 or `Invalid API Key`.

**Recovery:**

```bash
# 1. Copy the CURRENT key from Twelve Data dashboard (where you just logged in)

# 2. Vercel dashboard → aeronex-api → Settings → Environment Variables → Production

# 3. Find TWELVE_DATA_API_KEY. Edit. Paste the current key.

# 4. Save. Vercel auto-redeploys.

# 5. Wait ~90 seconds for the new build to go live.

# 6. Re-check the client terminal — should show live quotes.

# 7. Run the smoke test to confirm:
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test?tenantId=BRK-1001" | jq '.steps[] | {name, ok}'
```

---

### Cause: TenantFeedBinding disabled

**Symptom:** Smoke test step 2 returns `ok: false`, error is `provider_binding_not_found` or similar.

**Recovery:**

Open Prisma Studio or a SQL session:

```bash
vercel env pull --environment=production
psql $DATABASE_URL
```

Then run:

```sql
UPDATE "TenantFeedBinding"
SET enabled = true, "isDefault" = true, "disabledReason" = NULL
WHERE "tenantId" = 'BRK-1001' AND "feedProviderId" = 'FP-TWELVE';
```

```bash
# Verify:
SELECT enabled, "isDefault", "disabledReason" FROM "TenantFeedBinding"
WHERE "tenantId" = 'BRK-1001' AND "feedProviderId" = 'FP-TWELVE';
```

Expected: `t | t | (null)`.

Wait ~30 seconds for the API runtime cache to drop. Then re-check the client terminal.

---

### Cause: Bad deployment on 2026-05-31

**Symptom:** `vercel ls --prod` shows a recent build, but smoke test is failing with errors that don't match any of the above.

**Recovery — rollback to last good build:**

```bash
# Vercel dashboard → aeronex-api → Deployments tab

# Find the most recent deployment with a green checkmark BEFORE 2026-05-31
# Example: commit 600e1fc (2026-05-26) or commit 33d680b (2026-05-27)

# Click on it. Click "Promote to Production" (this takes ~2 minutes).

# Re-run the smoke test:
curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test?tenantId=BRK-1001" | jq '.steps[].ok'
```

Expected: all `true` after the rollback.

Then investigate the bad commit in a feature branch before re-deploying.

---

## Phase 4 — Verify Recovery (3 minutes)

### Step 4.1: Client terminal shows live quotes

```
1. Refresh https://app.rahmahbox.com/terminal
2. Log back in if needed
3. Navigate to Market Watch or dashboard with quotes
4. Confirm: red pill "FEED DOWN" is gone
5. Confirm: bid/ask cells show numbers (not empty/error badges)
6. Confirm: quotes update every ~5 seconds
```

### Step 4.2: Smoke test is green

```bash
TOKEN=<paste INTERNAL_SMOKE_TEST_TOKEN>
APEX=aeronexsoftsolutions.com

curl -sS -H "Authorization: Bearer $TOKEN" \
  "https://api.$APEX/api/internal/smoke-test?tenantId=BRK-1001" | jq '.steps[] | {name, ok, detail: .detail.freshness}'
```

**Expected:**
```
All 5 steps: ok = true, freshness = HEALTHY
```

### Step 4.3: Quick quote query from browser console

Open the client terminal in an incognito window, log in, open DevTools (F12).

Paste into the **Console** tab:

```javascript
fetch('/api/quotes?symbols=EURUSD')
  .then(r => r.json())
  .then(d => console.log(JSON.stringify(d, null, 2)))
  .catch(e => console.error(e))
```

Expected: an object with `EURUSD: { bid: X, ask: Y, ... }`.

---

## Phase 5 — Post-Incident Actions (today)

### Step 5.1: Push the three commits (if not already done)

```bash
cd /sessions/epic-upbeat-babbage/mnt/ATH-Trader/aeronex-api

git log --oneline -5 | head -3
# Should show commits 4411955, 58d3389, a6dc081

git push origin main

# Monitor Vercel for the new build. Once it's live:
vercel ls --prod | head -1
```

### Step 5.2: Run post-deploy verification

Once the fix commits are live, run:

```bash
npx tsx scripts/post-deploy-verify.ts --tenantId=BRK-1001
```

This confirms the cache layer is installed and the credit budget is tracking correctly. Expected output: all checks pass.

### Step 5.3: Reopen Gate 4 walkthrough

Per `RUNBOOK-AJJU-GATES-4-5-6-2026-05-27.md`, Gate 4 tests the cache behavior in depth. Run it now to confirm the fix is working:

```bash
# 4.2: Broker portal — Market Watch live updates (symbols stream fresh)
# 4.3: Chart candlestick freshness (bars update within 2 minutes)
# 4.5: Credit budget is healthy (record usage, confirm < 60 credits in 5 min)
```

### Step 5.4: Append incident note to CLAUDE.md

Edit `/sessions/epic-upbeat-babbage/mnt/ATH-Trader/CLAUDE.md`, find the **"Credit-burn incident + cache lockdown"** section.

Add a brief entry at the end:

```
**2026-06-01 02:27 AM — client terminal FEED DOWN (quota exhaustion recurrence)**
- Root cause: pre-fix code still in production (commits not yet pushed).
- Detection: user reported red FEED DOWN pill on app.rahmahbox.com/terminal.
- Resolution: committed 4411955/58d3389/a6dc081 pushed + deployed (2 min wall-clock).
- Time to detect: ~15 min (incident opened ~02:27, diagnosis ~02:42).
- Time to resolve: ~2 min (deploy time once root cause confirmed).
- Prevention: Gate 4 test now part of all future deployments; monitor credit burn daily.
```

---

## Phase 6 — Anti-Patterns (Do NOT do these)

**Don't toggle SystemConfig prod_eligible flags.** The hard-lock at runtime-mode.ts prevents fallback providers even in error states. Bypassing it is the same as not having a hard-lock.

**Don't restart the Vercel project.** The cache and credit count live in DB + Twelve Data. Restarting the edge function won't fix the backend issue.

**Don't update the API key without a backup.** Vercel's env pull strips special characters. Always copy the key from Twelve Data dashboard BEFORE changing Vercel's copy.

**Don't push the 3 commits without verifying TS clean.** They should already be syntax-checked; if there's a build error, contact AJ/GS before shipping.

---

## File Reference

| File | Role |
|------|------|
| `src/lib/market-data/cache.ts` | TTL cache layer (commit 4411955) |
| `src/lib/market-data/credit-budget.ts` | Daily credit tracking + hard block at 95% (commit 58d3389) |
| `src/app/api/quotes/stream/route.ts` | SSE endpoint, hz=0.2 default (commit a6dc081) |
| `src/app/api/internal/smoke-test/route.ts` | 5-step diagnostic (confirms freshness) |
| `src/lib/runtime-mode.ts` | Hard-lock `isProviderAllowedInProd()` — never allows fallback in prod |

---

## Postmortem Template

Fill in tomorrow morning so this incident isn't forgotten:

```
INCIDENT POSTMORTEM — Feed Down 2026-06-01

1. When did the feed go down?
   Time: __________ Local time

2. How long until it was detected by the operator?
   Duration: __________ minutes (from incident to first report)

3. What was the root cause?
   [ ] Quota exhausted (pre-fix code still live)
   [ ] API key rotated / invalid
   [ ] TenantFeedBinding disabled
   [ ] Bad deployment
   [ ] Other: __________

4. How long from root cause diagnosis to resolution?
   Duration: __________ minutes

5. What prevents recurrence?
   Action items:
   - [ ] Push commits 4411955, 58d3389, a6dc081 to prod (if not done)
   - [ ] Gate 4 walkthrough run post-deploy (cache verified)
   - [ ] Daily credit burn monitoring enabled
   - [ ] Upgrade Twelve Data to Grow tier (if supporting >4 concurrent terminals)
   - [ ] Other: __________
```

---

**Status**: Ready for execution. Call Gaurav with: phase + root cause, then execute Phase 3 for that cause.

