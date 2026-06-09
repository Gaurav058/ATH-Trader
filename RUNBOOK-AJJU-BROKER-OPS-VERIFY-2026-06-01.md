# Broker Portal — Post-Deploy Operations Verification

**Date**: 2026-06-01  
**Operator**: Gaurav (`gsforspotify05@gmail.com`, BROKER_ADMIN)  
**Live Tenant**: BRK-1001 (Rahmah Box)  
**Portal URL**: `https://brokermy.rahmahbox.com/toyota`  
**Status**: Ready post-quota-reset (Twelve Data daily limit refreshed 2026-06-01 UTC 00:00)

---

## Preconditions

- [ ] **Twelve Data quota window is fresh** — smoke test endpoint returns all 5 steps with `ok=true` and `freshness=fresh` (or `HEALTHY`)
- [ ] **Latest broker-terminal deploy landed on Vercel** — record SHA: `____________________________`
- [ ] **Logged in as `gsforspotify05@gmail.com`** (BROKER_ADMIN) on `https://brokermy.rahmahbox.com/toyota`
- [ ] **No active user sessions in other windows** (or use private/incognito to avoid cache bleed)

---

## Section A — Heading Consistency Walk

Per the UI audit (`MAP-AJ-BROKER-HEADINGS-2026-06-01.md`), verify that each sidebar tab's page heading matches or semantically aligns with the sidebar label. The sidebar uses CSS uppercase; the page heading is title case.

**Instructions**: Click each sidebar item in the list below. Confirm the page `<h1>` heading reads exactly as the sidebar label (allowing for case normalization and minor suffixing like "All" or "Dashboard").

| Sidebar Group | Sidebar Label | Route | Expected Heading | Observed Heading | Status | Notes |
|---|---|---|---|---|---|---|
| **COMMAND CENTER** | Dashboard | `/` | Operations Dashboard | | ☐ Pass ☐ Fail | |
| — | AI Console | `/ai-console` | AI Risk Console (or AI Console) | | ☐ Pass ☐ Fail | |
| — | News & Updates | `/news` | News Feed (or News & Updates) | | ☐ Pass ☐ Fail | |
| **CLIENTS** | All Clients | `/clients` | Clients | | ☐ Pass ☐ Fail | |
| — | Prospects | `/clients/prospects` | Prospects | | ☐ Pass ☐ Fail | |
| — | Pipeline | `/clients/pipeline` | Client Pipeline (or Pipeline) | | ☐ Pass ☐ Fail | |
| **ACCOUNTS** | All Accounts | `/accounts` | Accounts | | ☐ Pass ☐ Fail | |
| — | Account Groups | `/account-groups` | Account Groups | | ☐ Pass ☐ Fail | |
| — | Account Restrictions | `/accounts/restrictions` | Account Restrictions | | ☐ Pass ☐ Fail | |
| — | Inactive Accounts | `/accounts/inactive` | Inactive Accounts | | ☐ Pass ☐ Fail | |
| **TRADES** | Open Trades | `/trades/open` | Open Trades | | ☐ Pass ☐ Fail | |
| — | Closed Trades | `/trades/closed` | Closed Trades | | ☐ Pass ☐ Fail | |
| — | Pending Orders | `/trades/pending` | Pending Orders | | ☐ Pass ☐ Fail | |
| — | Trade Blotter | `/trades/blotter` | Trade Blotter | | ☐ Pass ☐ Fail | |
| **REPORTS** | Statements | `/reports/statements` | Account Statements (or Statements) | | ☐ Pass ☐ Fail | |
| — | P&L Reports | `/reports/pnl` | Profit & Loss (or P&L Reports) | | ☐ Pass ☐ Fail | |
| — | Activity Logs | `/reports/activity` | Activity Log (or Activity Logs) | | ☐ Pass ☐ Fail | |
| — | Fee Reports | `/reports/fees` | Fee Schedule (or Fee Reports) | | ☐ Pass ☐ Fail | |
| **MONEY** | Deposits | `/money/deposits` | Deposit Requests (or Deposits) | | ☐ Pass ☐ Fail | |
| — | Withdrawals | `/money/withdrawals` | Withdrawal Requests (or Withdrawals) | | ☐ Pass ☐ Fail | |
| — | Transfers | `/money/transfers` | Account Transfers (or Transfers) | | ☐ Pass ☐ Fail | |
| — | Commissions | `/money/commissions` | Commission Schedule (or Commissions) | | ☐ Pass ☐ Fail | |
| **RISK & MONITORING** | Symbol Watch | `/risk/symbols` | Symbol Risk Parameters (or Symbol Watch) | | ☐ Pass ☐ Fail | |
| — | AI Risk Manager | `/risk/ai-risk` | AI Risk Manager | | ☐ Pass ☐ Fail | |
| — | Exposure Monitor | `/risk/exposure` | Live Exposure (or Exposure Monitor) | | ☐ Pass ☐ Fail | |
| — | Margin Monitor | `/risk/margin` | Margin Health Dashboard (or Margin Monitor) | | ☐ Pass ☐ Fail | |
| — | Liquidity Monitor | `/risk/liquidity` | Liquidity Watch (or Liquidity Monitor) | | ☐ Pass ☐ Fail | |
| **INTEGRATIONS** | LP Bridges | `/integrations/lp-bridges` | Liquidity Provider Bridges (or LP Bridges) | | ☐ Pass ☐ Fail | |
| — | Feed Providers | `/integrations/feed` | Market Data Feeds (or Feed Providers) | | ☐ Pass ☐ Fail | |
| — | Payment Processors | `/integrations/psp` | Payment Service Providers (or Payment Processors) | | ☐ Pass ☐ Fail | |
| — | Webhooks | `/integrations/webhooks` | Webhook Management (or Webhooks) | | ☐ Pass ☐ Fail | |
| **GOVERNANCE** | Audit Trail | `/governance/audit` | Audit Search (or Audit Trail) | | ☐ Pass ☐ Fail | |
| — | Compliance Flags | `/governance/compliance` | Compliance Flags | | ☐ Pass ☐ Fail | |
| — | Approval Queue | `/governance/approvals` | Pending Approvals (or Approval Queue) | | ☐ Pass ☐ Fail | |
| — | Policies | `/governance/policies` | Trading Policies (or Policies) | | ☐ Pass ☐ Fail | |
| **SUPPORT** | Tickets | `/support` | Support Tickets (or Tickets) | | ☐ Pass ☐ Fail | |
| — | FAQs | `/support/faqs` | Frequently Asked Questions (or FAQs) | | ☐ Pass ☐ Fail | |
| — | Contact Support | `/support/contact` | Get Help (or Contact Support) | | ☐ Pass ☐ Fail | |
| **UTILITY** | Settings | `/settings` | Broker Settings (or Settings) | | ☐ Pass ☐ Fail | |
| — | Notifications | `/settings/notifications` | Notification Preferences (or Notifications) | | ☐ Pass ☐ Fail | |
| — | Team | `/settings/team` | Team Management (or Team) | | ☐ Pass ☐ Fail | |

**Summary**: Total items checked: `____/40`. Pass: `____`. Fail: `____`.

If any row is marked **Fail**, note the exact page heading observed and file a bug report (see Section E template below).

---

## Section B — Operational Sanity Check

No-regression baseline: each sidebar group's primary action should load without errors, display data where expected, and show no console errors or HTTP 500 responses.

| Sidebar Group | Primary Action | Quick Check | Status | Notes |
|---|---|---|---|---|
| **COMMAND CENTER** | Click Dashboard | Tiles render (no empty boxes); AI Console tab responds when clicked | ☐ Pass ☐ Fail | |
| **CLIENTS** | Click All Clients | Table renders with ≥1 row (Phase C-Test account visible); Prospects page loads; Pipeline kanban renders | ☐ Pass ☐ Fail | |
| **ACCOUNTS** | Click All Accounts | Table renders; trader account visible; Account Groups page loads | ☐ Pass ☐ Fail | |
| **TRADES** | Click Open Trades | All four tabs (Open/Closed/Pending/Blotter) load without error. Open may be empty; Closed/Blotter will show history. | ☐ Pass ☐ Fail | |
| **REPORTS** | Click Statements | Four sub-pages (Statements, P&L, Activity, Fee) all load; no blank tables | ☐ Pass ☐ Fail | |
| **MONEY** | Click Deposits | Four sub-pages (Deposits, Withdrawals, Transfers, Commissions) all load; tables render (may be empty) | ☐ Pass ☐ Fail | |
| **RISK & MONITORING** | Click Symbol Watch | Symbol list loads; Exposure/Margin/Liquidity monitors render; AI Risk Manager responds | ☐ Pass ☐ Fail | |
| **INTEGRATIONS** | Click LP Bridges | LP-01 visible; Feed Providers shows FP-TWELVE (active, default); PSP and Webhooks load | ☐ Pass ☐ Fail | |
| **GOVERNANCE** | Click Audit Trail | Audit entries load; Compliance/Approvals/Policies pages render | ☐ Pass ☐ Fail | |
| **SUPPORT** | Click Tickets | Tickets/FAQs/Contact all load without error | ☐ Pass ☐ Fail | |
| **UTILITY** | Click Settings | Settings/Notifications/Team pages load; no JS errors in console | ☐ Pass ☐ Fail | |

**Console errors?** Open DevTools (`F12`). Check Console tab for any red errors. If present, record and include in bug report.

**Summary**: Total sections checked: `____/11`. Pass: `____`. Fail: `____`.

---

## Section C — Live Feed Sanity (Critical Post-Quota-Reset Check)

This verifies the core feed pipeline is functioning after the Twelve Data daily quota reset.

### C.1 Symbol Watch — Live Quotes

1. Navigate to **Risk & Monitoring → Symbol Watch** (or equivalent Market Watch view)
2. Confirm these five symbols are visible and showing live bid/ask:
   - **EURUSD** (forex base)
   - **GBPUSD** (forex)
   - **XAUUSD** (gold, was broken pre-alias; should now resolve)
   - **BTCUSD** (crypto)
   - *(One additional symbol of your choice for 5-symbol watchlist)*

3. For each symbol, record the current **bid/ask spread**. Wait **30 seconds**, then refresh the page. Confirm **bid and ask both changed** (not frozen).

4. **Feed status indicator**: Look for a **FEED LIVE** pill or badge. It should NOT show "Lagging", "Stale", "Down", or error state.

- [ ] EURUSD: Bid _______ Ask _______ | After 30s: Bid _______ Ask _______ | Status: ☐ Fresh ☐ Stale ☐ Error
- [ ] GBPUSD: Bid _______ Ask _______ | After 30s: Bid _______ Ask _______ | Status: ☐ Fresh ☐ Stale ☐ Error
- [ ] XAUUSD: Bid _______ Ask _______ | After 30s: Bid _______ Ask _______ | Status: ☐ Fresh ☐ Stale ☐ Error
- [ ] BTCUSD: Bid _______ Ask _______ | After 30s: Bid _______ Ask _______ | Status: ☐ Fresh ☐ Stale ☐ Error
- [ ] Other: _________ | Status: ☐ Fresh ☐ Stale ☐ Error

### C.2 Chart Candlestick Freshness

1. From Symbol Watch (or Dashboard), open a **chart** for any symbol (suggest EURUSD)
2. Set timeframe to **1-minute bars**
3. Confirm:
   - [ ] Bars build left-to-right (newest on the right)
   - [ ] No gaps between candles
   - [ ] Rightmost candle is the current minute and updates live

4. **Timestamp check**: The rightmost candle should be **< 5 minutes old**. Record the timestamp: `__________`

5. **Repeat for XAUUSD and BTCUSD** (crypto may lag ~1 min; acceptable).

### C.3 SSE Stream Live (DevTools)

1. Open **DevTools** → **Network tab**
2. Navigate back to Symbol Watch (or keep chart open)
3. Look for a request to `/api/quotes/stream`. Confirm:
   - [ ] Request is open (not red/failed)
   - [ ] Content-Type is `text/event-stream`
   - [ ] Traffic updates every ~5 seconds (events appearing in the timeline)

### C.4 Credit Budget Health Check

Open a terminal and tail Vercel logs:

```bash
vercel logs --prod -f | grep -i credit | head -5
```

Expected output: `[credit-budget] twelve-data: <N>/800 credits used (<pct>%), ok=true`

Record the credit count: `____/800` (e.g., `45/800`).

- [ ] Credit usage < 200 (comfortable headroom)
- [ ] Credit usage 200–500 (acceptable but monitor)
- [ ] Credit usage > 500 (investigate — possible cache leak or fast polling)

**If credit usage is > 600**, see **Stop Conditions** below.

**Section C Summary**:
- [ ] All 5 symbols show fresh bid/ask (not frozen)
- [ ] Chart bars are < 5 min old
- [ ] SSE stream is open and streaming every ~5 seconds
- [ ] Credit budget < 200 or within expected range

---

## Section D — Stop Conditions (Rollback / Escalation Triggers)

**STOP here and do NOT proceed if any of the following are true:**

| Condition | Action |
|---|---|
| Vercel build failed mid-deploy (TypeScript or lint error) | Check Vercel dashboard for error. Fix code locally, re-deploy. |
| **Feed status shows STALE or EXPIRED after 5+ minutes** of running this checklist | The smoke-test passed, but feed degraded in the portal. Likely edge cache stale. Purge Vercel edge cache and redeploy: `vercel --prod`. If still stale after 60s, page Claude/AJ. |
| **Any sidebar tab returns HTTP 500** (white error page, not a loading state) | Check Vercel logs: `vercel logs --prod | grep 500`. Identify failing endpoint. Do not retry; page Claude. |
| **Credit usage exceeds 800** (quota exhausted) | Daily reset is 2026-06-02 UTC 00:00. If we burn another 800 credits, upgrade Twelve Data plan or reduce symbol count. Contact Gaurav. |
| **Console shows repeated JS errors** on every page load (not a one-time transient error) | Hard-refresh (`Ctrl+Shift+R`). If errors persist, check Vercel build logs for regex or asset issues. Page AJ. |
| **Symbol Watch shows only 1–2 symbols, others missing or "Not Found"** | Symbol alias script may not have run or symbol coverage is incomplete. Run: `npx tsx scripts/set-fp-twelve-symbol-aliases.ts --check`. If changes are pending, apply: `npx tsx scripts/set-fp-twelve-symbol-aliases.ts`. |

**If ANY stop condition is true, do not proceed to Section E (bug reporting). Instead, escalate to Claude/AJ with the condition details.**

---

## Section E — Bug Report Template

**Use this template to report any failed row from Section A or Section B.** Paste into Slack or Jira ticket.

---

### Bug Report Template

**Title**: `[Broker Portal] <Component> — <Issue Type> on <Date>`

**Environment**: Production (`brokermy.rahmahbox.com/toyota`)

**User**: `gsforspotify05@gmail.com` (BROKER_ADMIN)

**Issue Summary**:
*e.g., "Symbol Watch page heading reads 'Symbol Risk Parameters' instead of 'Symbol Watch' per sidebar label."*

**Affected Section**:
- [ ] Section A (Heading Consistency)
- [ ] Section B (Operational Sanity)
- [ ] Section C (Feed Sanity)

**Steps to Reproduce**:
1. Log in as BROKER_ADMIN
2. Navigate to [URL]
3. Observe [behavior]

**Expected Behavior**: [what should happen]

**Actual Behavior**: [what actually happened]

**Severity**:
- [ ] Low (cosmetic, no impact on trading)
- [ ] Medium (feature partially broken, workaround exists)
- [ ] High (feature broken, no workaround)
- [ ] Critical (security or data loss risk)

**Screenshots**: [paste screenshot or HTML of DevTools error]

**Vercel Deployment SHA**: [from preconditions above]

**Timestamp**: [when you observed the issue]

---

---

## Post-Verification Checklist

After passing Sections A–C and the Stop Conditions, you are cleared to:

- [ ] **Run Gate 5 trade execution tests** (from `RUNBOOK-AJJU-GATES-4-5-6-2026-05-27.md`)
- [ ] **Monitor credit burn** over the next 2 hours (target < 200 credits)
- [ ] **Log this verification**: note the date, deploy SHA, Section A/B/C pass rate, and credit count in a log file or Slack thread for audit trail
- [ ] **Notify team**: post "Broker ops verified — all green" in operations channel

---

## Quick Reference — Key Contacts & Logs

| Need | Command / Link |
|---|---|
| Tail Vercel logs (all) | `vercel logs --prod -f` |
| Filter for credit warnings | `vercel logs --prod -f \| grep -i credit` |
| Filter for feed errors | `vercel logs --prod -f \| grep -i "feed\|provider\|twelve"` |
| Smoke test (pre-flight) | `curl -sS -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN" https://api.aeronexsoftsolutions.com/api/internal/smoke-test \| jq '.'` |
| Current Vercel deployment | `vercel ls --prod \| head -1` |
| Purge edge cache | `vercel --prod` |

---

**Document Version**: 2026-06-01  
**Author**: AJJU (QA Release Engineer)  
**Status**: Ready for execution post-Twelve-Data-quota-reset
