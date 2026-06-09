# AJ — Feed-Down Code-Path Trace
**Date**: 2026-06-01  
**Symptom**: FEED DOWN pill (red) on client terminal; Market Watch shows "No symbols match filter", Chart shows "Loading chart data…", Bid/Ask empty  
**Root cause context**: Running pre-fix code without cache/credit-budget controls. Quota exhaustion on Twelve Data basic tier (800/day) is the primary suspect.

---

## Failure modes ranked by likelihood

### #1: Twelve Data daily quota exhausted (95 % likely)
**Trigger condition**: Pre-fix code at `/api/quotes` with per-symbol unbatched calls + zero cache. Open client terminal for 3+ min with 5-symbol Market Watch polling at 1 Hz = ~300 credits/min exhaustion pattern. Quota hard-cut by Twelve Data at 800/day resets at UTC 00:00.

**Code path**: `aeronex-api/src/lib/market-data/providers/twelve-data.ts:200–240`  
- Line 215: `fetch(url.toString())` to Twelve Data API without cache checkfirst.
- Line 233: `if (!response.ok) throw new Error(...)` — catches HTTP 429 Quota Exceeded.
- Line 238: `if (data.status === "error") throw new Error(...)` — catches Twelve Data error payload.
- Both errors bubble to `route.ts:25` where `.catch((e) => e)` swallows and passes to `marketDataDegradedResponse`.

**Log signature in Vercel**: Search for:
- `Twelve Data request failed with HTTP 429`
- `Twelve Data returned an error` (if Twelve Data sends HTTP 200 + `{"status":"error","message":"..."}`)
- `[twelve-data] symbol lookup returned 0 results` (when missing symbols fallback)

**Confirm with**:
```bash
# Via smoke-test endpoint (most direct)
curl -s -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN" \
  'https://api.aeronexsoftsolutions.com/api/internal/smoke-test?tenantId=BRK-1001'
# Look for step 2 (provider.resolve) or step 3 (market.quote.EURUSD) to fail
# If step 3 error is "Twelve Data request failed with HTTP 429" → quota exhausted

# Or direct quote check
curl -s 'https://api.aeronexsoftsolutions.com/api/quotes?symbols=EURUSD' \
  -H 'Authorization: Bearer ...' 
# Should return 503 with header "X-Provider-Reason: upstream-error"
```

**Resolution**: Wait for UTC 00:00 quota reset. The cache + credit-budget fixes (commits `4411955`, `58d3389`, `a6dc081`) have NOT been deployed to prod yet — they are local only. Deploy them immediately to prevent re-occurrence. Estimated ETA: ~3 min if credits reset soon, else until midnight UTC.

---

### #2: `FP-TWELVE` ↔ `BRK-1001` binding disabled or missing
**Trigger condition**: InfraOS admin accidentally disabled the feed binding, or the binding row was deleted, or the tenant was deleted. `resolveConfiguredMarketDataRuntime` finds no active TenantFeedBinding.

**Code path**: `aeronex-api/src/lib/market-data/runtime.ts:282–289`
- Line 282: `if (!configuredProvider)` — binding resolution returned null.
- Line 283: `if (prodStrict)` → true (prod locked).
- Line 284: Throw `ProviderNotAllowedInProdError(..., "no-binding", "No feed-provider binding configured; production requires a Twelve Data binding.")`.

**Log signature in Vercel**:
- `ProviderNotAllowedInProdError: No feed-provider binding configured`
- Response status: 503
- Response header: `X-Provider-Reason: no-binding`

**Confirm with**:
```bash
# Check DB directly (need access to Neon console or psql)
SELECT * FROM "TenantFeedBinding" WHERE "tenantId" = 'BRK-1001' AND enabled = true;
# Should return one row with feedProviderId pointing to FP-TWELVE and isDefault=true

# Or via smoke-test step 2 (provider.resolve)
curl -s -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN" \
  'https://api.aeronexsoftsolutions.com/api/internal/smoke-test?tenantId=BRK-1001' | jq '.steps[1]'
# Should show ok=true; if ok=false, error will be "No feed-provider binding configured"
```

**Resolution**: Check `TenantFeedBinding` table. Restore the binding if missing:
```sql
INSERT INTO "TenantFeedBinding" ("tenantId", "feedProviderId", environment, "isDefault", enabled, "createdAt")
VALUES ('BRK-1001', 'FP-TWELVE', 'PROD', true, true, NOW());
```

---

### #3: Twelve Data API key invalid, rotated, or unset
**Trigger condition**: `TWELVE_DATA_API_KEY` env var changed, rotated by Twelve Data admin, or stripped by `vercel env pull` (known bug with special chars). Code tries to call Twelve Data with blank/bad key.

**Code path**: `aeronex-api/src/lib/market-data/providers/twelve-data.ts:200–204`
- Line 202: `if (!runtime.credentialValue) throw new Error("Twelve Data credential reference is not configured")`.
- Line 212: `url.searchParams.set("apikey", runtime.credentialValue)` — uses bad key.
- Line 215: `fetch()` → Twelve Data rejects with HTTP 401 or 403.
- Line 233: `if (!response.ok) throw new Error("Twelve Data request failed with HTTP 401/403")`.

**Log signature in Vercel**:
- `Twelve Data credential reference is not configured` (if credentialValue is null)
- `Twelve Data request failed with HTTP 401` (if key is bad but present)
- Response headers: `X-Provider-Reason: credential-missing` or `upstream-error`

**Confirm with**:
```bash
# Check if key is set (will be masked in CLI output)
vercel env ls | grep TWELVE_DATA_API_KEY
# If blank or missing, pull from Vercel dashboard and re-set

# Or via smoke-test step 2
curl -s -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN" \
  'https://api.aeronexsoftsolutions.com/api/internal/smoke-test?tenantId=BRK-1001' | jq '.steps[1]'
# Will show ok=false, error="Twelve Data credential reference is not configured"
```

**Resolution**: Copy the live API key from Vercel dashboard (Settings → Environment Variables) and verify it's not truncated or stripped. Re-set it if needed:
```bash
vercel env add TWELVE_DATA_API_KEY
# Paste the full key from the dashboard
```

---

### #4: `isProdStrict()` returns false, simulated adapter thrown instead of 503
**Trigger condition**: `NEXTAUTH_URL` or `AERONEX_ENV` misconfigured. Code thinks it's not prod and tries to serve synthetic data, but the caller explicitly passed `allowFallback: false`.

**Code path**: `aeronex-api/src/lib/market-data/runtime.ts:178–184`
- Line 182: `if (isProdStrict())` → false (misconfigured).
- Line 183: Throw `ProviderNotAllowedInProdError(..., "simulated-fallback-blocked", "...")`.

**Log signature in Vercel**:
- `ProviderNotAllowedInProdError: simulated-fallback-blocked`
- Response status: 503
- Response header: `X-Provider-Reason: simulated-fallback-blocked`

**Confirm with**:
```bash
# Check env vars
vercel env ls | grep -E "(NEXTAUTH_URL|AERONEX_ENV|NODE_ENV)"
# NEXTAUTH_URL should be https://api.aeronexsoftsolutions.com (NOT localhost)
# AERONEX_ENV should be 'prod'
# NODE_ENV should be 'production'
```

**Resolution**: Verify env vars match the table in CLAUDE.md. Both must be set. Redeploy.

---

### #5: Session auth fails (401) on `/api/quotes`
**Trigger condition**: Browser session expired, JWT invalid, or RBAC check fails. Request arrives without valid auth context.

**Code path**: `aeronex-api/src/app/api/quotes/route.ts:11–16`
- Line 12: `const ctx = await authorize(req, {...})` — checks JWT + RBAC.
- Line 17: `if (!isCtx(ctx)) return ctx` — if auth failed, ctx is an error Response.

**Log signature in Vercel**:
- HTTP 401 response (not 503)
- Response body: `{"error":"unauthorized"}` or similar

**Confirm with**:
```bash
# Without auth header, should get 401
curl -s 'https://api.aeronexsoftsolutions.com/api/quotes?symbols=EURUSD'
# HTTP 401 Unauthorized

# With valid session cookie (from browser dev tools)
curl -s 'https://api.aeronexsoftsolutions.com/api/quotes?symbols=EURUSD' \
  -H 'Cookie: next-auth.session-token=...' 
# Should return 200 or 503 (not 401)
```

**Resolution**: Check browser DevTools → Application → Cookies for `next-auth.session-token`. If missing or expired, log out and log back in.

---

## Smoke-test diagnostic shape

**Success (all 5 steps ok)**:
```json
{
  "ok": true,
  "tenantId": "BRK-1001",
  "overallDurationMs": 234,
  "steps": [
    { "step": "db.ping", "ok": true, "durationMs": 12 },
    { "step": "provider.resolve", "ok": true, "durationMs": 8, "detail": { "providerKey": "twelve-data", "providerId": "FP-TWELVE", "hasCredential": true, "strictProd": true } },
    { "step": "market.quote.EURUSD", "ok": true, "durationMs": 45, "detail": { "symbol": "EURUSD", "bid": "1.0950", "ask": "1.0952", "updatedAt": "2026-06-01T02:27:30Z", "freshness": "fresh" } },
    { "step": "market.ohlc.EURUSD.1m", "ok": true, "durationMs": 42, "detail": { "symbol": "EURUSD", "interval": "1m", "barCount": 10, "freshness": "fresh" } },
    { "step": "market.symbols.lookup.EUR", "ok": true, "durationMs": 18, "detail": { "resultCount": 5 } }
  ]
}
```

**Failure on quota exhaustion (step 3 or 4)**:
```json
{
  "ok": false,
  "tenantId": "BRK-1001",
  "steps": [
    { "step": "db.ping", "ok": true, "durationMs": 10 },
    { "step": "provider.resolve", "ok": true, "durationMs": 6, "detail": { "providerKey": "twelve-data", "providerId": "FP-TWELVE", "hasCredential": true } },
    { "step": "market.quote.EURUSD", "ok": false, "durationMs": 8, "error": "Twelve Data request failed with HTTP 429" },
    { "step": "market.ohlc.EURUSD.1m", "ok": false, "durationMs": 0, "error": "Twelve Data request failed with HTTP 429" },
    { "step": "market.symbols.lookup.EUR", "ok": false, "durationMs": 0, "error": "Twelve Data request failed with HTTP 429" }
  ]
}
```

---

## Single command to run right now

```bash
# Replace $TOKEN with the actual INTERNAL_SMOKE_TEST_TOKEN from Vercel env
curl -s -H "Authorization: Bearer $TOKEN" \
  'https://api.aeronexsoftsolutions.com/api/internal/smoke-test?tenantId=BRK-1001' | jq '.'
```

If step 3 or 4 shows `"error": "Twelve Data request failed with HTTP 429"` → **quota exhausted**. Contact Twelve Data support or wait for UTC 00:00 reset, then deploy the cache + credit-budget fixes (commits `4411955`, `58d3389`, `a6dc081`) from origin.

If step 2 fails → binding, credential, or env var issue. Check the specific error in the step detail.
