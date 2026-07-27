# Mobile vs Web — Residual Gap Audit (post Phase 5A/5B)

> Reviewers: AJ + GS + AJJU
> Date: 2026-06-10
> Scope: every web route/component/dialog vs mobile equivalent

## 1. Executive Summary

11 entirely missing routes on mobile. 6 web modules have no mobile equivalent at all. **Two screens still ship hardcoded MOCK data** (wallet.tsx, history.tsx) — P0 blocker.

Margin-level "—" bug: **fixed in this session** by patching `/api/accounts/me` with live equity/usedMargin/freeMargin/marginLevel math (same pattern as the floating-pnl + leverage-gate fixes).

## 2. Critical: Mock-data Still Live (P0 Blockers)

| Screen | File | Bug |
|---|---|---|
| **Wallet** | `app/(app)/(tabs)/wallet.tsx` | `const transactions = MOCK_TRANSACTIONS` — users see fake $10k balance + fake deposits regardless of actual account |
| **History** | `app/(app)/(tabs)/history.tsx` | `import { MOCK_HISTORY }` — closed-trades list is hardcoded. Filter chips operate on mock data. |
| **Profile** | `app/(app)/(tabs)/profile.tsx` | `MOCK_KYC_STATUS` for KYC badge — should query `/api/clients/kyc` |

## 3. Route Parity — Missing on Mobile

11 web routes have NO mobile equivalent:

- `/accounts/performance` — dashboard with P&L breakdown + asset allocation
- `/accounts/[id]` — account detail (equity, margin, swap, commission breakdown)
- `/accounts/leverage` — leverage + group change request workflow
- `/accounts/notices` and `/accounts/notices/[id]` — broker notifications/margin calls
- `/orders/[id]` — order detail + modify/cancel
- `/transactions/[id]` — transaction detail page
- `/funds/reports` — deposit/withdrawal statement reports
- `/settings/api-keys` — API key generation
- `/pamm` — PAMM/MAM investor allocation
- `/copy` — Copy Trading provider list
- `/ai-help` — AI support chatbot
- `/support`, `/support/tickets`, `/support/tickets/[id]`, `/support/messages`, `/support/help` — entire support hub

7 routes have **partial parity** (incomplete feature set):
- `/accounts` — web has account list+detail+switcher; mobile has only balance strip
- `/orders` — web has pending orders list; mobile has none (Trade tab is live quotes only)
- `/positions/[id]` — web has full detail page; mobile has inline FlatList card
- `/transactions/[id]` — web detail; mobile list-only
- `/market` — web has watchlist+chart; mobile has chart-only
- `/funds/history` — web full page; mobile shows 5–10 recent in wallet
- `/settings/profile` — web shows broker relation + identity; mobile shows email + tenant only
- `/settings/preferences` — web: theme + density + timezone + decimals + order-confirm; mobile: theme only (Phase 5B)
- `/agreement/re-accept` — no explicit mobile screen for re-acceptance

## 4. Component Parity Gaps

| Component | Web Path | Mobile | Status |
|---|---|---|---|
| **Global status bar** | `workspace/status-bar.tsx` | none | ❌ Missing |
| **Navigator panel** | `workspace/navigator-panel.tsx` | none | ❌ Missing — no account-switcher UI |
| **Account switcher** | navigator-panel + account picker | none | ❌ Missing — single-account only |
| Market watch favorites ⭐ | `workspace/market-watch.tsx` | none | ❌ Missing |
| Chart drawing tools | `workspace/chart-panel.tsx` | basic chart | ⚠️ Partial |
| Indicator menus | `workspace/chart-panel.tsx` | none | ❌ Missing |
| Calc / Alert dialogs | `dialogs/*` | none | ❌ Missing |
| New ticket dialog | `dialogs/new-ticket-dialog.tsx` | none | ❌ Missing (no support tickets on mobile) |
| Close trade dialog | `dialogs/close-trade-dialog.tsx` | native Alert.alert() | ⚠️ Different |

Mobile **has parity** for: SL/TP modify (Phase 5A), Order ticket (different UX model), AccountStrip, bottom tabs, Feed status badge (Phase 5A), Transactions screen (Phase 5A), theme toggle (Phase 5B).

## 5. Three-Voice Review

### AJ — frontend architecture
Most concerned about the systematic absence of a **global shell** on mobile. Web has coordinated shell (status-bar + navigator-panel + bottom-tabs); mobile has only bottom-tabs. We've lost the persistent **account-switcher**. Every time a user needs to switch accounts they have to log out and log back in.

Mock-data rot in wallet.tsx + history.tsx is inexcusable. These aren't placeholder skeletons; they're hardcoded constants that will ship to real users showing a $10k balance that isn't theirs. **P0 BLOCKER — fix before any further Phase 5 work.**

**Disagree with GS**: I don't think deferring PAMM/Copy/AI to Phase 7 is acceptable without explicit product sign-off. Can't tell investors "mobile doesn't support copy trading."

### GS — product manager
**Must-have by launch**: live wallet & history (P0), account details page (P1), leverage page (P1), orders list (P1). Total ~3 engineer-weeks.

**Defer to Phase 7**: support tickets, PAMM, Copy trading — all feature-gated, 0 customers in Q2.

**Disagree with AJJU**: deferring support tickets to Phase 7 is correct. We're not even running a support ticketing backend (it's feature-flagged with no endpoint consumption). Mobile doesn't need to lead adoption.

### AJJU — QA lead
Live-data bugs found in test:
- Wallet tab: hardcoded transactions. Refresh doesn't update. **Users can't trust it.**
- History tab: same issue. Sorting by Profit/Loss filters mock data.
- Account strip marginLevel "—": **backend bug acknowledged. Patch landing this session.**

**Move "Orders list" from P1 to P0**: can't verify trade workflows (place → pending → modify → close) without an orders list. Test plans don't run without this.

**Disagree with AJ**: the problem isn't shell architecture — it's incomplete feature coverage. We can ship without a global status bar if we're consistent. What we can't ship is hardcoded mock data showing a $10k balance, then the trader opens web and sees the real balance and loses trust.

## 6. Consensus Punch-List (Phase 6 — DO NOT SHIP WITHOUT THESE)

### P0 — release blockers
1. **Fix wallet.tsx MOCK_TRANSACTIONS** → live query to `/api/transactions` (S effort)
2. **Fix history.tsx MOCK_HISTORY** → live query to `/api/trades?status=CLOSED` (S effort)
3. **Fix margin-level "—"** → patched this session in `/api/accounts/me` (S, done)
4. **Account switcher UI** — modal/sheet on AccountStrip showing `/api/accounts` list (M effort)
5. **Orders list / pending orders view** — new screen + tab or modal (M effort)

### P1 — Phase 6 must-haves
6. Account details page `/accounts/[id]` (M)
7. Leverage/settings page (M)
8. Global status bar (account code + leverage + margin% + feed status + ping + timezone) (S)
9. Notices `/accounts/notices` (M)
10. Live profile data (replace MOCK_KYC_STATUS with real `/api/clients/kyc`) (S)

### P2 — Phase 7
11. Support tickets UI
12. Advanced chart tools (drawing, indicators, crosshair OHLC)
13. Market watch favorites ⭐
14. PAMM/MAM (feature-gate dependent)
15. Copy trading (feature-gate dependent)
16. API keys management

### P3 — Defer
- AI Help, Funds reports, Dashboard analytics
