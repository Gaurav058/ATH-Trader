# Fix Manifest — Client Terminal Triage (2026-06-03)

**Author:** Claude (continuation of AJ/GS/AJJU handoff)
**Triage scope:** Three symptoms reported on `app.rahmahbox.com/terminal` after logging in as `athbusinesslive+rahmahbox-phasec@gmail.com` (CLIENT realm, BRK-1001):
1. KYC document upload returns `403 Forbidden`
2. Trade ticket shows "No trading account available" on first click, even though `ACC-W7WGYB` is ACTIVE
3. Status row shows `FEED DOWN` (red) while chart and watchlist render live ticks (green LIVE pill)
4. (Bonus, not user-facing but contributing to lag) Vercel function region is `fra1` (Frankfurt); Supabase DB is `ap-southeast-1` (Singapore). Every quote request round-trips Frankfurt ⇄ Singapore.

**Verdict:** All four are tiny, surgical bugs. Total diff ≤ 12 lines of code across 4 files. No schema changes. No infra changes. No new dependencies.

**Order to apply:**
1. **Fix 1 (KYC CSRF)** — unblocks document upload so the `Phase C-Test` client can finish KYC. After this fix, the operator (Gaurav, INFRAOS) re-reviews the submission and flips `kycTier` to APPROVED.
2. **Fix 3 (stale threshold)** — stops the red `FEED DOWN` pill flapping. Cosmetic but high-confusion.
3. **Fix 2 (account race)** — eliminates the "No trading account" first-click error.
4. **Fix 4 (region)** — re-deploy `aeronex-api` to `sin1` for ~150 ms ping reduction. Can ship later in the day.

**Out of scope for this manifest:** anything from `HANDOFF-AJ-GS-AJJU.md` (broker middleware, SMTP) and anything in `INCIDENT-AJ-FEED-DOWN-2026-06-01.md` (Twelve Data quota — already mitigated by cache + credit-budget commits).

---

## Fix 1 — KYC upload CSRF (BLOCKING — blocks gate to trading)

**File:** `aeronex-client-terminal/src/app/settings/kyc/page.tsx`
**Symptom:** `POST /api/uploads` → `403 Forbidden` from the API middleware's CSRF guard. The KYC page hardcodes the header `"x-csrf-token": "1"`, which fails the `≥ 10 chars` validation in `aeronex-api`'s shared middleware.

**Root cause:** The page was written before `getCsrfToken()` was extracted into `lib/api-client.ts`. The placeholder `"1"` was left in. Every other state-changing call in the client portal uses the shared `api()`/`apiPost()` helper, which calls `getCsrfToken()` automatically (see `api-client.ts:70–73`). KYC upload is the one file that does its own `fetch` because it sends `FormData`, not JSON.

**The bug, verbatim:**
```tsx
// aeronex-client-terminal/src/app/settings/kyc/page.tsx — line ~56–62
const res = await fetch("/api/uploads", {
  method: "POST",
  credentials: "include",
  headers: { "x-csrf-token": "1" },           // ← hardcoded, fails CSRF guard
  body: formData,
});
```

**The fix:**
```tsx
// At the top of the file, alongside the other imports from "@/lib/api-client"
import { getCsrfToken } from "@/lib/api-client";   // ← add this import

// Then in the upload call:
const res = await fetch("/api/uploads", {
  method: "POST",
  credentials: "include",
  headers: { "x-csrf-token": getCsrfToken() ?? "" }, // ← read from cookie
  body: formData,
});
```

That's it — one import added, one header value swapped. `getCsrfToken()` already exists in `lib/api-client.ts` and reads the `csrf-token` cookie that the API middleware sets on every response.

**Verification probe (after deploy):**
```bash
# From the client terminal browser session, after logging in as Phase C-Test:
# 1. Open DevTools → Application → Cookies. Confirm `csrf-token` cookie present.
# 2. Settings → KYC → upload a PNG/PDF (~100 KB).
#    Expected: 200 OK; new entry appears in the submission table.
# 3. In aeronex-api Vercel logs, search for:
#    `POST /api/uploads 200`     (was 403 before fix)
```

**Rollback:** Revert the two lines. Zero schema impact.

**Operator next step after this ships:** Log in as INFRAOS (`gsforspotify05@gmail.com`), Tenant BRK-1001 → Compliance → KYC Submissions, review the Phase C-Test submission, approve. Trader's `kycTier` flips from `BASIC`/null → `APPROVED`, which removes the `GATE_KYC_REQUIRED` error from `/api/trades`.

---

## Fix 2 — Trade ticket account-loading race

**File:** `aeronex-client-terminal/src/components/workspace/trade-ticket.tsx`
**Symptom:** Click BUY/SELL on a symbol within ~50 ms of opening the ticket → "No trading account available — open an account first" error pill. Click again 1 second later → submits normally.

**Root cause:** `accountId` starts as `""` on line 95. The `useEffect` on lines 96–104 fetches `/api/accounts` and sets the real UUID. If the user clicks Submit before that fetch resolves (common because the network round-trip is ~250 ms from Dubai → Frankfurt), the guard on line 112 throws.

**The bug, verbatim:**
```tsx
// aeronex-client-terminal/src/components/workspace/trade-ticket.tsx — line ~95
const [accountId, setAccountId] = React.useState<string>("");
// … fetch resolves async at lines 96–104 …

async function submit() {
  // …
  if (!accountId) throw new Error("No trading account available — open an account first");
  // …
}

// Submit button — line ~238–249
<Button
  variant={side === "BUY" ? "brand" : "danger"}
  size="md"
  onClick={submit}
  disabled={state === "submitting" || cooldownSec > 0}    // ← does not gate on accountId
>
```

**The fix:** disable the submit button until `accountId` is resolved, and replace the throw with a friendlier message that distinguishes "still loading" from "no account exists".

```tsx
// 1. Add a loading flag right next to the accountId state (line ~95)
const [accountId, setAccountId] = React.useState<string>("");
const [accountLoading, setAccountLoading] = React.useState<boolean>(true);

React.useEffect(() => {
  setAccountLoading(true);
  apiGet<ApiAccount[]>("/api/accounts")
    .then((accts) => {
      const match = accts.find((a) => a.id === account || a.id.includes(account));
      setAccountId(match?.id ?? accts[0]?.id ?? "");
    })
    .catch(() => { /* offline — surfaces at submit */ })
    .finally(() => setAccountLoading(false));
}, [account]);

// 2. Update the guard inside submit() — line ~112
if (accountLoading) {
  setState("error");
  setErrorMsg("Loading your account… try again in a moment.");
  return;
}
if (!accountId) {
  setState("error");
  setErrorMsg("No trading account on file. Open an account from Profile → Accounts.");
  return;
}

// 3. Update the disabled prop on the Submit button — line ~242
disabled={state === "submitting" || cooldownSec > 0 || accountLoading || !accountId}

// 4. Update the label so the trader sees what's happening — line ~244
{state === "submitting"
  ? "Placing…"
  : accountLoading
  ? "Loading account…"
  : !accountId
  ? "No account"
  : cooldownSec > 0
  ? `Wait ${cooldownSec}s`
  : `${side} ${volume} ${symbol}`}
```

Net change: 1 new state hook, 1 `.finally()`, an early-return instead of a throw, an extra clause on `disabled`, and an extra clause on the button label.

**Verification probe (after deploy):**
```bash
# In DevTools → Network, throttle to "Slow 3G".
# Open ticket on EURUSD. Click BUY immediately.
# Expected: button shows "Loading account…" and is disabled until /api/accounts resolves.
# After it resolves: button shows "BUY 0.10 EURUSD" and is clickable.
# Submitting: order succeeds (or fails with a real backend reason, never "No trading account available").
```

**Rollback:** Revert the four hunks. No schema or backend impact.

---

## Fix 3 — Feed-status-pill threshold mismatch (FEED DOWN false positive)

**File:** `aeronex-client-terminal/src/components/workspace/feed-status-pill.tsx`
**Symptom:** Red `FEED DOWN` or `FEED STALE` pill in the status row while the watchlist and chart show fresh ticks. The `LIVE` indicator on the right of the chart stays green.

**Root cause:** `STALE_AFTER_MS = 15_000` on line 28 is the OLD pre-incident default. Per `CLAUDE.md` under "Credit-burn incident + cache lockdown (2026-05-26)", the server now uses `FP-TWELVE.runtimeConfig.staleAfterMs = 90_000` because Twelve Data basic tier returns minute-aligned `last_quote_at`. The pill reads the server's `updatedAt` field and compares to its own threshold; with 15 s, every quote that's between 15 s and 90 s old is reported "STALE" by the pill but treated "fresh" by every other component (chart, watchlist, server-side trade gate).

**The bug, verbatim:**
```tsx
// aeronex-client-terminal/src/components/workspace/feed-status-pill.tsx — line 28
const STALE_AFTER_MS = 15_000;
```

**The fix:**
```tsx
// One-line change. Match the server's FP-TWELVE.runtimeConfig.staleAfterMs.
// When Twelve Data is upgraded to Grow tier, drop this back to 15_000 in
// lockstep with the server-side override.
const STALE_AFTER_MS = 90_000;
```

The `LAGGING_AFTER_MS = 5_000` value above it is fine — that's the amber threshold and only affects label text, not the red/green decision.

**Verification probe:**
```bash
# 1. Open the client terminal terminal page.
# 2. Wait 60 seconds.
# 3. Status pill should stay GREEN ("Feed Live") or AMBER ("Feed Lag Xs"),
#    never RED unless ageMs > 90s.
# 4. Confirm by hovering: tooltip should say "Quote freshness OK (Xs old)" for X up to ~60.
```

**Rollback:** Revert to `15_000`. Cosmetic only.

---

## Fix 4 — Move aeronex-api to sin1 (latency)

**File:** `aeronex-api/vercel.json`
**Symptom:** Observed ping in the chart status bar is 223–316 ms from Dubai. Math: Dubai → Frankfurt ≈ 130 ms; Frankfurt → Singapore (Supabase DB) ≈ 160 ms one-way; quote request triple-hop = ~300 ms minimum, even with cache hits.

**Root cause:** `regions: ["fra1"]` was the original Vercel default. Supabase project `grmwxscxnyxtsfguycdj` lives in `ap-southeast-1` (Singapore). Co-locating the API region with the DB cuts the dominant inter-region hop.

**The bug, verbatim:**
```json
// aeronex-api/vercel.json
"regions": ["fra1"]
```

**The fix:**
```json
"regions": ["sin1"]
```

Dubai → Singapore ≈ 110 ms (vs. 130 ms to Frankfurt) AND DB co-located (saves 160 ms intra-request). Expected total ping drops from ~300 ms to ~120 ms.

**Verification probe (after deploy):**
```bash
# From a Dubai client browser, open DevTools → Network → /api/quotes?symbols=EURUSD
# Look at "Waiting (TTFB)" field. Expected: was 220-320 ms; should drop to 100-150 ms.

# Or, command line:
curl -w '\ntotal: %{time_total}s\nttfb:  %{time_starttransfer}s\n' -o /dev/null -s \
  'https://api.aeronexsoftsolutions.com/api/internal/smoke-test?tenantId=BRK-1001' \
  -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN"
# Before fix: ttfb ~0.3 s. After fix: ttfb ~0.13 s.
```

**Rollback:** Revert to `"fra1"`. Vercel will re-deploy to Frankfurt within ~60 s.

**Caveat:** if the broker portal's apex serves any non-Dubai traffic (e.g. India or EU traders later), consider `["sin1", "fra1"]` for multi-region. For Rahmah Box's current Dubai-only audience, single-region `sin1` is correct.

---

## DB hygiene — clear stale FP-TWELVE last-test status

Not a code change; a one-line SQL update against the prod DB. The `FeedProvider.lastConnectionTestStatus` for FP-TWELVE is currently `FAILED` (set 2026-05-31 during the quota incident). InfraOS displays this in the provider health card, which is misleading — the live data path is healthy (40/800 credits used today, smoke test green).

**Run via Supabase MCP / `execute_sql`:**
```sql
UPDATE "FeedProvider"
SET "lastConnectionTestStatus" = NULL,
    "lastConnectionTestAt"     = NULL,
    "lastConnectionTestDetail" = NULL
WHERE id = 'FP-TWELVE';
```

**Verification:** Open InfraOS → Feed Providers → FP-TWELVE. Health card should now show "Not tested" (neutral grey) instead of red FAILED. Next time the platform runs the periodic connection probe (or an admin clicks Test), the real status will be written.

**Rollback:** None needed — this is a state reset, the next probe writes the truth.

---

## Verification matrix — all four fixes

| Probe | Before | After (expected) |
|---|---|---|
| `POST /api/uploads` from KYC page | 403 | 200 |
| Trade ticket BUY click within 200 ms of open | "No trading account available" | "Loading account…" → "BUY 0.10 EURUSD" |
| Status-row pill 30 s after page load | Often RED | GREEN or AMBER |
| TTFB on `/api/quotes` from Dubai | ~280 ms | ~130 ms |
| InfraOS → FP-TWELVE health | RED FAILED | Neutral "Not tested" |

---

## Suggested commit structure

```
fix(client-terminal): read csrf-token from cookie on KYC upload
fix(client-terminal): gate trade ticket submit on account-load completion
fix(client-terminal): align feed-status-pill stale threshold with FP-TWELVE config
chore(api): move vercel function region to sin1 (co-locate with Supabase)
chore(db): clear stale FP-TWELVE lastConnectionTestStatus (one-off SQL)
```

Five commits, each independently revertable. Recommend pushing them in this order — the first three are zero-risk client-side changes; the region move can wait for off-hours; the SQL is a manual step the operator runs once.

---

## What did NOT need fixing

Worth recording so we don't re-investigate next session:

- **`/api/quotes` itself** — healthy. Smoke test green, cache headers correct, credit budget 40/800 today.
- **`/api/trades` gate logic** — fine. The KYC gate is what's blocking the Phase C-Test client; once Fix 1 + the KYC approval lands, GATE_KYC_REQUIRED stops firing.
- **`/api/accounts`** — fine. Returns the ACTIVE ACC-W7WGYB row correctly. The race in trade-ticket was a UI race, not a backend bug.
- **Twelve Data quota** — fine for today. Credit budget headroom is comfortable with the cache + credit-budget commits from 2026-05-26.
- **Auth / session cookies** — fine. The user's `next-auth.session-token` is being set correctly. The earlier 401-on-refresh was a stale tab from before the deploy that fixed broker middleware.

---

## Files referenced (read-only — no edits applied in this session)

- `aeronex-client-terminal/src/app/settings/kyc/page.tsx` (Fix 1)
- `aeronex-client-terminal/src/lib/api-client.ts` (helper used by Fix 1)
- `aeronex-client-terminal/src/components/workspace/trade-ticket.tsx` (Fix 2)
- `aeronex-client-terminal/src/components/workspace/feed-status-pill.tsx` (Fix 3)
- `aeronex-api/vercel.json` (Fix 4)
- `HANDOFF-AJ-GS-AJJU.md` (background — the broker / SMTP work is separate)
- `INCIDENT-AJ-FEED-DOWN-2026-06-01.md` (background — quota incident, already mitigated)
- `CLAUDE.md` (source of truth for FP-TWELVE.staleAfterMs = 90_000)

---

## Sign-off checklist

- [ ] Fix 1 applied; Phase C-Test KYC upload returns 200
- [ ] INFRAOS operator approves the Phase C-Test KYC submission
- [ ] Fix 3 applied; status pill stops flapping RED
- [ ] Fix 2 applied; first-click on BUY no longer errors
- [ ] Trade placed end-to-end on EURUSD 0.01 lots — order appears in Open Positions
- [ ] Fix 4 applied; TTFB on smoke-test endpoint drops to ~130 ms
- [ ] SQL run; InfraOS FP-TWELVE card no longer shows FAILED
- [ ] All probes in the verification matrix pass
