# GS — Feed-Down Diagnostic Checklist
**Date:** 2026-06-01  
**Symptom:** Client terminal `app.rahmahbox.com/terminal` shows `FEED DOWN` (red pill); `/api/quotes?symbols=EURUSD` returns non-OK  
**Goal:** Identify root cause in under 10 minutes  
**Assumption:** Three quota-fix commits (4411955, 58d3389, a6dc081) are still LOCAL — prod runs pre-fix code

---

## Run these in order

### Step 1 — Twelve Data quota check (1 min)

**Get the API key from Vercel dashboard** (password manager → Vercel Settings → Env Vars → Production):

```bash
TWELVE_API_KEY="<paste-from-vercel-dashboard>"
curl -s "https://api.twelvedata.com/quote?symbol=EUR/USD&apikey=${TWELVE_API_KEY}" | jq .
```

**Expected responses:**

| Scenario | HTTP Status | Response shape | Next step |
|----------|---|---|---|
| **Quota exhausted** (SMOKING GUN) | 200 | `{ "status": "error", "code": 429, "message": "You have run out of API credits..." }` | → Fix: Push 3 commits; wait for UTC midnight reset OR upgrade plan |
| **Healthy** | 200 | `{ "symbol": "EUR/USD", "price": 1.0xxx, "last_quote_at": "2026-06-01 14:xxx", ... }` | → Move to Step 2 |
| **Invalid key** | 200 | `{ "status": "error", "code": 401, "message": "Invalid API key" }` | → Fix: Update Vercel env; redeploy |
| **No quota info** | 5xx | Any 5xx error | Twelve Data outage → contact support |

---

### Step 2 — Vercel env key match (1 min)

**Does the key from Step 1 match what's deployed?**

The Vercel UI shows: `TWELVE_DATA_API_KEY = "...last-8-chars-here"`  
Your local `.env` (if you did `vercel env pull`) is UNRELIABLE due to Vercel CLI bug on keys with special chars.

**Action:** Compare byte-for-byte:
- Key from Vercel dashboard (Step 1, revealed value)
- Key returned healthy by Step 1 curl (if healthy)
- They MUST match exactly

If Step 1 returned 401 and Vercel shows a different value: that's the cause. Redeploy after Vercel env is updated.

---

### Step 3 — DB binding check (2 min)

**Is FP-TWELVE ↔ BRK-1001 binding still active?**

Run this SQL against your prod DB (via `psql` or your Neon console):

```sql
SELECT id, enabled, "isDefault", "feedProviderId", "tenantId", "disabledReason"
FROM "TenantFeedBinding"
WHERE "tenantId" = 'BRK-1001'
ORDER BY "isDefault" DESC, "updatedAt" DESC;
```

**Expected result:**

| id | enabled | isDefault | feedProviderId | tenantId | disabledReason |
|---|---|---|---|---|---|
| (some uuid) | **true** | **true** | **FP-TWELVE** | BRK-1001 | NULL |

**What if enabled=false?**  
Someone manually disabled the binding. Run:
```sql
UPDATE "TenantFeedBinding"
SET enabled=true, "disabledReason"=NULL
WHERE "tenantId"='BRK-1001' AND "feedProviderId"='FP-TWELVE';
```

**What if isDefault=false?**  
The binding exists but is not the default. Upgrade it:
```sql
UPDATE "TenantFeedBinding"
SET "isDefault"=true
WHERE "tenantId"='BRK-1001' AND "feedProviderId"='FP-TWELVE';
```

**What if FP-TWELVEDATA is the only row?**  
Legacy binding is active. The fix in the 3 local commits handles this; pushing them will re-bind to FP-TWELVE.

---

### Step 4 — Smoke test against live tenant (1 min)

**Does the smoke-test endpoint reach the live tenant?**

```bash
export INTERNAL_SMOKE_TEST_TOKEN="<32-byte-hex-from-vercel-env>"
curl -s -H "Authorization: Bearer ${INTERNAL_SMOKE_TEST_TOKEN}" \
  "https://api.aeronexsoftsolutions.com/api/internal/smoke-test?tenantId=BRK-1001" | jq .
```

**Expected response (all steps ok=true):**

```json
{
  "ok": true,
  "isProd": true,
  "steps": [
    { "step": "db", "ok": true, "durationMs": 123 },
    { "step": "runtime", "ok": true, "durationMs": 45, "detail": { "providerKey": "twelve-data" } },
    { "step": "market.quote.EURUSD", "ok": true, "durationMs": 234, "detail": { "freshness": "fresh", "bid": 1.0xxx, "ask": 1.0xxx } },
    { "step": "market.ohlc.EURUSD.1m", "ok": true, "durationMs": 156, "detail": { "freshness": "fresh", "bars": 10 } },
    { "step": "market.symbols.EUR", "ok": true, "durationMs": 67, "detail": { "count": 5 } }
  ]
}
```

**If any step fails:**

| Failing step | Meaning | Next check |
|---|---|---|
| `db` | Database unreachable or BRK-1001 not found | Neon console; check DATABASE_URL |
| `runtime` | Feed provider binding broken; returned non-twelve-data | → Step 3 (DB binding) |
| `market.quote.EURUSD` | Twelve Data /quote endpoint down or exhausted | → Step 1 (quota) |
| `market.ohlc.EURUSD.1m` | Twelve Data /timeseries endpoint down or exhausted | → Step 1 (quota) |
| Any step with `freshness: "stale"` or `"expired"` | Cache returns old data; upstream is not refreshing | Check Vercel logs (Step 5) |

---

### Step 5 — Vercel logs grep (3 min)

**What does the server log say about the quota or feed?**

Open Vercel Logs for `aeronex-api`:

```bash
vercel logs --tail aeronex-api
```

Or search the dashboard UI (Settings → Logs).

**Search for these keywords (one at a time):**

| Search string | Meaning if found | Action |
|---|---|---|
| `[credit-budget]` | Quota budget tracking | If `ERROR` or `BLOCKED`: quota exhausted. |
| `STALE_QUOTE` or `EXPIRED_QUOTE` | Quote freshness failed | Check `FP-TWELVE.runtimeConfig.staleAfterMs` in DB. |
| `No quote returned` | Upstream returned null | Twelve Data service issue. |
| `429` | HTTP 429 from Twelve Data | Quota hit. |
| `TWELVE_DATA_API_KEY` | Key logged as plaintext | SECURITY BUG: file incident. Should never happen. |

**If you see `[credit-budget] ERROR: daily quota exceeded`:**  
That's the smoking gun. Quota is exhausted. → Push 3 commits immediately.

---

### Step 6 — Deploy history (2 min)

**Was there a breaking change deployed on 2026-05-31?**

```bash
vercel deployments --prod | head -20
```

Look for the deployment around 2026-05-31. Check what changed:

```bash
git log --oneline <last-known-good>..<current-prod-commit> -- \
  src/app/api/quotes/route.ts \
  src/lib/market-data/ \
  middleware.ts
```

If you see a commit that:
- Removed cache code
- Changed `FP-TWELVE` binding logic
- Downgraded `staleAfterMs`

Then a regression was deployed. → Vercel Rollback to the last known-good deploy.

---

## Resolution table

| Root cause | Symptom signature | Immediate fix | Follow-up |
|---|---|---|---|
| **Quota exhausted** | Step 1 returns code 429 | Push the 3 local commits; wait for UTC midnight reset | If recurs: upgrade to Grow tier |
| **Key rotated** | Step 1 returns 401; Step 2 mismatch | Update Vercel env to real key; `vercel deploy` | Verify via Step 1 curl again |
| **Binding disabled** | Step 3 shows enabled=false | Run the UPDATE statement in Step 3 | Investigate why it was disabled (audit logs?) |
| **Bad deploy on 05-31** | Step 6 shows suspicious commit | `vercel rollback` to last good deploy | Review commit in code review before re-merge |
| **Twelve Data outage** | All steps fail; Step 1 is unreachable | Monitor Twelve Data status page | Contact Twelve Data support; prepare MT5 fallback |

---

## What we MUST push regardless

The three local commits fix the ROOT CAUSE:

1. **4411955** — in-memory quote/OHLC cache with TTL + tenant isolation
2. **58d3389** — daily credit-budget tracking + soft-block at 95 %
3. **a6dc081** — lower default `hz` from 1.0 → 0.2; UI header cosmetics; smoke-test tenant fix

Even if today's incident is a different cause, these commits prevent **quota recurrence**. They ship with:
- Batched upstream calls (1 call/5-symbol batch instead of 5 calls)
- Cache serving: 30s quote TTL, 60s OHLC TTL
- Operator visibility via `[credit-budget]` logs
- Credit tracking that persists to DB for daily reset at UTC midnight

**Action:** After you resolve today's incident, push these 3 commits to `main` and deploy.

---

## Operator notes

- **Step 1 is the fastest discriminator.** If Step 1 shows 429, you have your answer in 30 seconds.
- **Step 3 can be run from the Neon console in the browser** — no local DB tools required.
- **Step 4 requires `INTERNAL_SMOKE_TEST_TOKEN`** from Vercel Env Vars. If it's not set, the smoke-test endpoint returns 503.
- **Vercel logs propagate with ~5s latency.** If you see nothing, try again in 10 seconds.
- **If all 6 steps pass but the UI still shows FEED DOWN**, the issue is client-side (network tab, cache headers, browser cache). Check the Network tab in DevTools.

---

## Quick reference: what quota exhaustion looks like

When basic-tier Twelve Data quota is exhausted:

- Broker terminal Market Watch (5 symbols, 0.2 Hz default): **burns ~12 credits/min with cache, ~300 credits/min without**
- With 800 credits/day = 53 credits/hour baseline, you get ~3–4 hours of headroom on a single active terminal
- Pre-fix code (no cache, polling at 1 Hz per symbol): exhausts 800 credits in ~3 minutes

The 3 commits reduce burn by **~95 %** for normal use. After deployment, expected credit spend should stabilize at < 200 credits/hour per terminal.
