# Smoke Test — Three Portals (InfraOS, BrokerOS, Client)

**Date**: 2026-06-01 (Mon)
**Operator**: ATH-TechHub (Gaurav)
**Scope**: Confirm all three portals + the shared API are live, reachable, type-clean, and route-complete after the broker heading-consistency commit (`4c41171`).

---

## A. What was checked from the sandbox (passed)

### A.1 Public surface reachability

| Origin | Probe | Result |
|---|---|---|
| `api.aeronexsoftsolutions.com` | `GET /api/health` | **200** · `{"ok":true,"ts":"2026-06-01T01:18:17.382Z"}` |
| `brokermy.rahmahbox.com` | `GET /toyota/login` | **200** · title `AeroNex · Broker Terminal` |
| `brokermy.rahmahbox.com` | `GET /toyota/` | **200** · auth gate `Loading session…` (expected) |
| `app.rahmahbox.com` | `GET /login` | **200** · title `ATH · Client Trading Terminal` |
| `app.rahmahbox.com` | `GET /` | **200** · auth gate `Loading session…` (expected) |
| `infra.aeronexsoftsolutions.com` | `GET /` | **empty** — DNS not yet bound (per project memory; not a regression) |

InfraOS is the ONLY surface that isn't yet reachable. That matches the open work in project memory: `infra.aeronexsoftsolutions.com` needs `vercel domains add` before InfraOS portal launch. Not a smoke-test failure — a known TODO.

### A.2 Codebase health (TypeScript)

| Package | `npx tsc --noEmit` | Errors |
|---|---|---|
| `aeronex-api` | exit 0 | 0 |
| `aeronex-broker-terminal` | exit 0 | 0 |
| `aeronex-client-terminal` | exit 0 | 0 |
| `aeronex-infraos` | exit 0 | 0 |

All four packages compile clean.

### A.3 Sidebar nav → page.tsx coverage (no dead nav links)

| Portal | Nav items | Page files present | Missing |
|---|---|---|---|
| BrokerOS | 38 | 38 | none |
| Client | 14 unique routes (15 nav entries — one is an `activePaths` alias for `/agreement`) | 14 | none |
| InfraOS | 31 | 31 | none |

Every sidebar item the user can click maps to a real `page.tsx`. No "page not found" landmines.

### A.4 Broker heading-consistency follow-up

The 8 broker heading edits shipped in `4c41171` are still in place on disk and on `origin/main`. Verified earlier: `/risk/symbols` now serves `title="Symbol Watch"` (user-confirmed in screenshot at 5:12 AM local).

---

## B. What needs you driving the browser (authenticated flows)

The sandbox can hit unauthenticated surfaces only. The substantive smoke test — login + tenant scoping + live data + money/trade ops — requires you logged in. Walk through these in order; each row is roughly one minute.

### B.1 BrokerOS — `https://brokermy.rahmahbox.com/toyota/`

Logged in as `gsforspotify05@gmail.com` (BROKER_ADMIN, BRK-1001):

| # | Page | What "OK" looks like |
|---|---|---|
| 1 | `/toyota/login` → submit | Lands on `/toyota/` Dashboard within 2 s. No console errors. |
| 2 | `/toyota/` (Dashboard) | Heading reads "Dashboard". Top cards render numbers, not skeletons stuck on shimmer. |
| 3 | `/toyota/clients` | "Clients" heading. Client list renders. At least one row (Phase C-Test). |
| 4 | `/toyota/accounts` | "Trading Accounts" heading. Account rows render. Balances are numbers, not `NaN`. |
| 5 | `/toyota/trades/open` | "Open Trades" heading. List renders (may be 0 rows — OK). |
| 6 | `/toyota/trades/orders` | "Orders" heading (was "Pending Orders" — verify it changed). |
| 7 | `/toyota/trades/history` | "History" heading (was "Trade History"). |
| 8 | `/toyota/reports` | "Advanced Reports" heading (was "Advanced Reports Hub"). |
| 9 | `/toyota/money/deposits` | "Deposits" heading. Queue renders. |
| 10 | `/toyota/money/withdrawals` | "Withdrawals" heading. |
| 11 | `/toyota/money/transfers` | "Internal Transfers" heading. |
| 12 | `/toyota/money/credits` | "Credit / Bonus" heading (was "Credit / Bonus Adjustments"). |
| 13 | `/toyota/risk/symbols` | "Symbol Watch" heading. **Investigate: page body shows "0 symbols · No symbols." — see C.1 below.** |
| 14 | `/toyota/risk/margin` | "Margin Alerts" heading. |
| 15 | `/toyota/risk/anomalies` | "AI Anomaly Detect" heading. |
| 16 | `/toyota/risk/exposure` | "Exposure Monitor" heading. Cards/grids render. |
| 17 | `/toyota/risk/lp-bridge` | "LP Bridge Monitor" heading. |
| 18 | `/toyota/integrations/psp` | "PSP Integration" heading. Provider cards render. |
| 19 | `/toyota/governance/users` | "Users" heading. Your user listed. |
| 20 | `/toyota/governance/audit` | "Audit Trail" heading. Search works. |
| 21 | `/toyota/governance/server` | "Server Management" heading. Subscription card renders. |
| 22 | `/toyota/governance/smtp` | "SMTP Configuration" heading. |
| 23 | `/toyota/governance/settings` | "Terminal Settings" heading. |
| 24 | `/toyota/support` | "Support Tickets" heading. |
| 25 | `/toyota/ai-console` | "AI Command Console" heading. |

### B.2 Client — `https://app.rahmahbox.com/login`

Logged in as `athbusinesslive+rahmahbox-phasec@gmail.com` (TRADER, BRK-1001):

| # | Page | What "OK" looks like |
|---|---|---|
| 1 | `/login` → submit | Lands on the client home / dashboard. |
| 2 | `/accounts` | Trading account(s) render. Balance + equity look right. |
| 3 | `/funds/deposit` | Deposit form loads. PSP options visible. |
| 4 | `/funds/withdraw` | Withdrawal form loads. |
| 5 | `/funds/transfer` | Internal Transfer form loads. |
| 6 | `/funds/history` | Transaction History renders. |
| 7 | `/funds/reports` | Reports page loads. |
| 8 | `/copy` | Copy Trading page (feature-flag gated — may show "feature off" message; OK). |
| 9 | `/pamm` | MAM/PAMM page (feature-flag gated; OK either way). |
| 10 | `/accounts/notices` | Notices page renders. |
| 11 | `/support` | Support page renders. |
| 12 | `/support/messages` | Messages page renders. |
| 13 | `/settings/profile` | Your profile renders. |
| 14 | `/settings/kyc` | KYC page renders. |
| 15 | `/agreement` | Legal documents page renders. |

**Live data check (most important — the credit-budget incident is recent):**

- Open the chart on any active symbol (EURUSD).
- Confirm bars appear within 5 s of page load.
- Watch the bid/ask tick at least once within 10 s.
- Keep the chart open for ~2 minutes. Open browser DevTools → Application → Local Storage → look for any `[credit-budget]` warnings in `console`. None expected with the 30-s quote cache + `hz=0.2` SSE cadence.

### B.3 InfraOS — **blocked: no DNS**

Per project memory, `infra.aeronexsoftsolutions.com` is not yet bound in Vercel domains. Two paths:

- **Defer**: leave InfraOS smoke until after the domain is added. To add it: `vercel domains add infra.aeronexsoftsolutions.com aeronex-infraos --team athbusiness-projects` then bind it as a production alias in the Vercel project.
- **Smoke-locally instead**: `cd aeronex-infraos && npm run dev` → `http://localhost:3000/` → walk the 31 nav items. Code compiles clean, so pages should render in dev.

If you'd rather I prep a single PR that adds the domain and the alias config, say the word.

---

## C. Findings to triage (not blocking)

### C.1 Symbol Watch page shows "0 symbols"

Your screenshot at 5:12 AM showed `/toyota/risk/symbols` rendering "0 symbols · No symbols." Project memory says EURUSD / GBPUSD / XAUUSD / BTCUSD are ACTIVE in SymbolMaster (set by `set-qa-symbol-lot-bounds.ts`). Two likely causes:

1. The page is querying SymbolMaster scoped to BRK-1001's binding, and the binding's symbol-set is empty (vs. the tenant having SymbolMaster rows). The `set-fp-twelve-symbol-aliases.ts` script seeded ALIASES on `FP-TWELVE.runtimeConfig`, not necessarily SymbolMaster rows for BRK-1001. Worth confirming with: `SELECT * FROM "SymbolMaster" WHERE "tenantId" = 'BRK-1001' LIMIT 5;`
2. The page is fetching from an endpoint that requires admin permissions you don't currently hold, returning [] silently instead of 403.

Easy diagnostic: open DevTools → Network → reload the page → look at the `/api/...` call(s) the page fires. The response will tell us which case it is.

### C.2 API smoke test (Bearer-gated) — run on your machine

You have `INTERNAL_SMOKE_TEST_TOKEN` in your Vercel env. From your terminal:

```bash
curl -s -H "Authorization: Bearer $INTERNAL_SMOKE_TEST_TOKEN" \
  https://api.aeronexsoftsolutions.com/api/internal/smoke-test | jq
```

Expected: all 5 steps `ok: true`, both `market.quote.EURUSD` and `market.ohlc.EURUSD.1m` with `freshness: "fresh"`. Quota counter (`[credit-budget]`) should report well under the 800/day basic-tier limit.

### C.3 InfraOS DNS

Outstanding from project memory. Decide whether to add the domain now or after BRK-1001 stabilizes.

---

## D. Verdict

| Surface | Verdict |
|---|---|
| API (`api.aeronexsoftsolutions.com`) | **HEALTHY** — `/api/health` 200 OK |
| BrokerOS (`brokermy.rahmahbox.com/toyota/`) | **HEALTHY at code + reachability level**; needs your B.1 walkthrough to confirm authenticated UX |
| Client (`app.rahmahbox.com/`) | **HEALTHY at code + reachability level**; needs your B.2 walkthrough + live-data check |
| InfraOS (`infra.aeronexsoftsolutions.com`) | **NOT REACHABLE** — DNS not bound. Code is clean (compiles, all 31 routes exist). |

No regressions detected from the heading-consistency commit. All four codebases TS-compile to zero errors. All 83 sidebar nav items map to a real page file.

Walk through B.1 and B.2; if anything stalls, screenshot it and I'll triage.
