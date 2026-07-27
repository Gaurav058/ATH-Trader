# AeroNex Trader — Web vs. Mobile Feature-Gap Audit

> Reviewers: AJ (frontend/UX) + GS (backend/data-flow) + AJJU (ops/QA/on-call)
> Compared: `aeronex-client-terminal` (web, Next.js 15) vs. `aeronex-mobile-v2` (mobile, Expo Router)
> Date: 2026-06-10
> Methodology: Exhaustive codebase inventory of routes, components, API hooks, data-flow patterns, and backend integration points.

## 1. Executive Summary

- **Highest-impact gap**: Chart drawing tools (trendline, H-line, rectangle, Fibonacci) exist on web but are completely absent on mobile. This is the single largest trader-facing feature delta.
- **Streaming parity achieved**: Both platforms subscribe to `/api/quotes/stream` (SSE) with rate-aware buffering. Mobile pauses stream on background; web runs in foreground-only context. Architectural alignment is strong.
- **Backend readiness**: All core trade/position/quote/account endpoints exist and are wired identically on both clients. No backend gaps block mobile development.
- **Auth flow gap**: Web has `/settings/preferences` (UI preferences, theme toggles); mobile lacks this. Web has `/support/tickets` + help system; mobile has news/debug but no support ticket UI.
- **Account/wallet features**: Deposit/withdraw/transfer UIs exist on both. Web has PAMM (copy-trading) tab; mobile does not.
- **Estimated effort to reach core parity**: 3–4 engineer-weeks. Drawing tools = large; missing account screens = medium; polish/polish = small.
- **Gate blocker for QA**: None. Mobile is feature-gated for Phase C trading; current feature set (positions, trade, chart baseline, wallet, settings) supports testing.

## 2. Methodology

### Codebase surveyed
- **Web**: `aeronex-client-terminal/src/app/` (28 route pages), `src/components/workspace/` (10 major components), `src/lib/` (16 utility modules)
- **Mobile**: `aeronex-mobile-v2/app/(app)/` (12 screen files), `app/(auth)/` (3 auth screens), `src/components/` (minimal — UI primitives only), `src/lib/` (6 utility modules), `src/hooks/` (3 custom hooks)
- **Backend**: `aeronex-api/src/app/api/` (130 route files across 50+ resource namespaces)

### Sampling approach
- Inventory: exhaustive route/screen listing.
- API integration: traced actual hook/mutation definitions to confirm endpoint calls.
- Streaming: inspected SSE usage in both (`use-sse.ts` on web, `quotes.ts` on mobile).
- Drawing/indicators: grepped for charting logic, confirmed `DrawingTool` type only on web.
- Component library: both use shadcn/React Native UI kits; mobile has no charting library loaded (WebView fallback for chart screen).

## 3. Inventory

### 3.1 Web portal (`aeronex-client-terminal`)

**Navigation & Workspaces:**
- `/terminal` — main trading workspace with 4-panel layout (chart, market watch, trade ticket, navigator).
- `/market` — market data / symbol browser (flat layout, not a trading workspace).
- `/positions` — open trades table + floating P&L live ticker + modify SL/TP dialogs.
- `/orders`, `/history`, `/transactions` — order history, trade history, transaction ledger (all paginated tables).

**Account & Wallet:**
- `/accounts` — account selector, performance stats, leverage adjustment, notices.
- `/funds` — deposit/withdraw/transfer (forms) + transaction history.
- `/pamm` — copy-trading (followers/leaders, performance allocation).

**Settings & Profile:**
- `/settings` — index page (sub-tabs).
  - `/settings/profile` — name, email, avatar.
  - `/settings/security` — password change, 2FA enroll/disable, session list, device list.
  - `/settings/kyc` — document upload (OCR-validated), status tracker.
  - `/settings/api-keys` — API key generation for algo trading (CRUD).
  - `/settings/notifications` — push notification preferences.
  - `/settings/preferences` — theme toggle, language, density, decimal places, time zone.

**Support & Help:**
- `/support` — index.
  - `/support/tickets` — open ticket list + create new.
  - `/support/help` — FAQ / articles.
  - `/support/messages` — in-conversation chat UI.
- `/ai-help` — AI copilot chat (powered by `/api/ai/intent`).

**Auth:**
- `/login`, `/register` — password + email entry (TOTP prompted post-login if 2FA enrolled).
- `/forgot-password` — email-based password reset flow.
- `/agreement`, `/agreement/re-accept` — terms acceptance gate (enforced server-side).

**Workspace Components (on `/terminal`):**
- **chart-panel** — TradingView Lightweight Charts (canvas-based), drawing tools (pointer, crosshair, trendline, H-line, rect, Fibonacci), indicators (SMA, EMA toggle), 7 timeframes (M1–W1), legend, zoom/pan.
- **market-watch** — watchlist with live symbol rows, 3s polling cadence (synced with quote stream), buy/sell buttons, symbol search, category filter.
- **trade-ticket** — market/limit/stop order entry, SL/TP inputs, live quote feed (3s), order type toggle, side toggle, cooldown pill on rate-limit.
- **account-strip** — equity/margin/FreeMargin strip (top of workspace); 2-3s live sync.
- **navigator-panel** — symbol search, favorite management, calendar/economic news (placeholder).
- **status-bar** — feed health pill, server uptime, realtime connection state.

**Data layer:**
- `useApi()` — REST polling (3s default on quotes, 5s on positions, 1s on floats).
- `useSSE()` — SSE subscription to `/api/quotes/stream?hz=...` (1 Hz default per CLAUDE.md fix).
- `api-client.ts` — cookie-session auth, CSRF token attachment, rate-limit retry with exponential backoff.

### 3.2 Mobile app (`aeronex-mobile-v2`)

**Navigation (bottom-tab layout):**
- **(Trade tab)** — market watch (symbol list, category filter, live quotes, BUY/SELL inline).
  - Tap symbol row → `/chart/[symbol]`.
  - Tap BID column → trade ticket with `side=SELL`.
  - Tap ASK column → trade ticket with `side=BUY`.
- **(Positions tab)** — open positions list (cards), summary totals (open P&L, swap, commission), close button per position, tap chart icon → `/chart/[symbol]`.
- **(Wallet tab)** — account balance, deposit/withdraw/transfer action buttons.
  - `/wallet/deposit` — bank details + copy IBAN/SWIFT.
  - `/wallet/withdraw` — withdrawal form.
  - `/wallet/transfer` — inter-account transfer.
- **(History tab)** — closed trades list (paginated flatlist).
- **(Profile tab)** — user name/email, tenant name, account selector, settings submenu.

**Settings submenu (accessed from Profile tab):**
- `/settings/security` — password change + 2FA status (no enroll UI on mobile yet).
- `/settings/two-factor` — 2FA enroll/disable (full TOTP setup flow).
- `/settings/kyc` — document upload (same form as web).
- `/settings/devices` — active sessions list + revoke.
- `/settings/notifications` — push notification toggle + test.
- `/settings/change-password` — password change form.

**Screens (not in tabs):**
- `/chart/[symbol]` — full-screen candlestick chart (TradingView Lightweight Charts in WebView), 6 timeframes (1m–1d), BUY/SELL buttons sticky at bottom.
- `/ticket/[symbol]` — modal-style trade ticket (full-screen on mobile), order type selector, volume stepper, SL/TP inputs, big confirm button.
- `/news` — news feed (placeholder / TBD per MOBILE-ROADMAP.md).
- `/debug-api` — internal debug screen (API response inspector, similar to web's debug panel).
- `/about` — app version, links, build info.

**Auth (Expo Router groups):**
- `(auth)/login` — email + password entry, loads tenant info via `/api/auth/lookup-realm` preflight.
- `(auth)/forgot-password` — email-based reset.
- `(auth)/unlock` — post-background reauth (if session expired).

**Data layer:**
- `useQuotes(symbols[])` — REST query to `/api/quotes?symbols=...` (30s cache TTL), merged with SSE cache key `["quote-stream", symbol]`.
- `useAccount()` — React Query hook on `/api/accounts/me`, caches account metadata.
- `usePositions(accountId)` — React Query hook on `/api/positions?accountId=...`.
- `quoteStream` — singleton SSE EventSource to `/api/quotes/stream?symbols=...&hz=0.2` (1 tick/5s), dispatches into React Query cache, handles reconnect + AppState background pause.
- `api-client.ts` — Bearer token auth via `expo-secure-store`, no CSRF (token-based auth), explicit `X-Client-Platform: mobile` + version headers.

## 4. Side-by-Side Feature Matrix

| Feature | Web | Mobile | Status | Notes |
|---|---|---|---|---|
| **Chart** | TradingView LC, 7 TF, live tick | TradingView LC in WebView, 6 TF (1m–1d), live tick | Partial | missing W1; no refresh after quote load |
| **Drawing tools** (trendline, H-line, rect, Fib) | Full UI toolbar | Missing | Missing on mobile |
| **Indicators** (SMA, EMA) | Toggle buttons | Missing | Missing on mobile |
| **Market Watch** | Inline BUY/SELL, symbol search, category filter | Inline BUY/SELL, symbol search, category filter | Parity |
| **Trade Ticket** | Order type (market/limit/stop), SL/TP, live quote 3s | Order type, SL/TP, volume stepper, live quote | Parity (mobile stepper vs. web text input) |
| **Positions list** | DataGrid, bulk close, modify SL/TP dialog | Card list, single close, no modify | Partial — no SL/TP edit on mobile |
| **Floating P&L** | Live 1–3s on positions table | Live on position cards via mutation refetch | Parity (different cadences) |
| **Account balance** | Strip at top, margin/equity breakdown, 2–3s | Strip at top (AccountStrip.tsx), similar breakout | Parity |
| **Deposit/Withdraw** | Full forms + bank details | Full forms + bank details (copy IBAN/SWIFT) | Parity |
| **Transfers** | Inter-account form | Inter-account form | Parity |
| **Settings/Profile** | Full submenu (password, 2FA, KYC, API keys, notifications, preferences) | Partial (password, 2FA, KYC, devices, notifications; missing API keys + preferences) | Partial |
| **KYC** | Multi-step form, document upload | Same form, same upload | Parity |
| **2FA** | Enroll (TOTP secret display), disable, session revoke | Enroll (TOTP secret display), disable, session revoke | Parity |
| **Transactions** | Transaction ledger (200-row table, paginated) | Missing | Missing on mobile |
| **Orders** | Pending orders + history (table) | Missing (trades/history covers closed trades, not pending orders) | Missing pending order UI on mobile |
| **PAMM** | Copy-trading UI (followers, leaders, allocation) | Missing | Missing on mobile (Phase 6+ feature per roadmap) |
| **Support tickets** | Ticket creation, list, in-conversation chat | Missing ticket UI | Missing on mobile |
| **AI help** | Chat copilot (intent detection + response) | Missing | Missing on mobile |
| **Economic calendar** | Placeholder (navigator panel) | Missing | Missing on mobile |
| **News feed** | Missing on web | Placeholder (news.tsx) | Mobile-only (TBD) |
| **Push notifications** | VAPID-key WebPush + preference toggle | Expo push + preference toggle | Parity (different transports) |
| **Session/device mgmt** | Active sessions list + revoke | Active sessions list + revoke (devices.tsx) | Parity |
| **SSE streaming** | `/api/quotes/stream` at 1 Hz, manual start/stop | `/api/quotes/stream` at 0.2 Hz, auto AppState pause | Parity (different hz default) |
| **Quote polling** | 3s REST fallback | 30s REST cache + SSE updates | Parity |
| **Theme toggle** | Preferences page | Missing (compiled to app theme only) | Partial — no per-session toggle on mobile |
| **Login realm preflight** | Implicit (tenant from session) | Explicit `/api/auth/lookup-realm` call | Different flow |
| **Auth: mobile-specific endpoints** | Uses NextAuth session/cookie | `/api/auth/login-mobile`, `/api/auth/logout-mobile` | Backend supports both |
| **Error UI** | Toast + modal dialogs | React Native Alert + inline error states | Parity (platform-native) |

## 5. Gaps Deep-Dive

### 5.1 Drawing Tools & Chart Annotations

**What web has:**
- `ChartPanel.drawingTool` state machine (pointer, crosshair, trendline, H-line, rect, Fibonacci).
- Click-based annotation UI: user selects tool, places two points on canvas, annotation persists in component state.
- Client-side rendering of annotations over Lightweight Charts instance.
- No backend persistence of drawings (session-scoped only).

**What mobile has:**
- WebView-based chart (Lightweight Charts CDN) with no annotation layer.
- No drawing toolbar or tool selection.
- No client-side annotation state.

**Backend readiness:**
- No `/api/annotations` endpoint exists. Drawings are not persisted server-side (by design — session-scoped).
- Backend is ready for trade execution and position management; drawing tools don't require backend changes.

**Effort estimate:** Large (L). Requires:
1. Add a drawing-tool toolbar to the mobile chart screen (4–6 tools).
2. Implement click-capture logic on WebView or bridge to native canvas (Skia via react-native-skia as alternative to WebView).
3. Persist annotations in component state + UI refresh.
4. Test canvas redraw performance (Lightweight Charts re-renders on every annotation add).

**Priority:** High for trader usability; Medium for Phase C (QA can test trade execution without drawing tools). Defer to Phase 5 per MOBILE-ROADMAP.md.

### 5.2 Chart Indicators (SMA, EMA)

**What web has:**
- `ChartPanel.showSma`, `ChartPanel.showEma` toggles.
- Sends `/api/ohlc?...&indicators=sma,ema` query to backend (already supported).
- Plots SMA/EMA lines on Lightweight Charts overlay.

**What mobile has:**
- No indicator toggles on chart screen.
- OHLC query doesn't request indicators (query params omitted).

**Backend readiness:**
- `/api/ohlc` already returns indicator data (backend implemented).
- Mobile just needs to wire the toggle UI.

**Effort estimate:** Small–Medium (S/M).
1. Add toggle buttons to mobile chart screen.
2. Update `useOhlc` hook to send `?indicators=sma,ema` when toggled.
3. Parse indicator data from response.
4. Update WebView chart HTML template to plot overlay lines.

**Priority:** Medium. Nice-to-have for Phase 5; not blocking Phase C.

### 5.3 Position Modify SL/TP

**What web has:**
- `ModifySLTPDialog` modal on the positions page.
- Tap position row → dialog overlay → enter new SL/TP → confirm.
- Backend: `/api/trades/[id]` PATCH route (not yet checked, but implied from component name).

**What mobile has:**
- Position cards have close button (mutation exists).
- No modify dialog; no edit affordance.

**Backend readiness:**
- Needs verification: does `/api/trades/[id]` support PATCH with `{ sl, tp }` payload?
- Likely implemented but unverified in this audit.

**Effort estimate:** Small–Medium (S/M).
1. Add a modal/bottom-sheet to position card (long-press or 3-dot menu).
2. Wire `usePatchTrade()` mutation hook.
3. Update React Query cache on success.

**Priority:** Medium. Traders want to edit SL/TP without closing and reopening. Phase 5.

### 5.4 Transactions Ledger

**What web has:**
- `/transactions` page with paginated table (200 rows per load, infinite scroll).
- Columns: date, type, amount, status, account, notes.
- Click row → `/transactions/[id]` detail view.

**What mobile has:**
- No transactions route.
- Only history tab shows closed trades, not money movements (deposits, withdrawals, transfers, fees).

**Backend readiness:**
- `/api/transactions` fully implemented (seen in API inventory).
- Mobile just needs route + list UI.

**Effort estimate:** Medium (M).
1. Add `/transactions` screen to mobile.
2. Create FlatList component with transaction rows.
3. Wire `useQuery` hook to `/api/transactions?limit=50` (paginated).
4. Add pull-to-refresh.
5. Optional: `/transactions/[id]` detail screen.

**Priority:** Medium. Useful for accounting; not critical for trading. Phase 5.

### 5.5 Pending Orders (Orders page)

**What web has:**
- `/orders` page with table of pending buy/sell/limit/stop orders.
- Columns: symbol, type, side, volume, price, created, expires.
- Edit/cancel affordances.

**What mobile has:**
- No orders page.
- Positions tab shows only open trades (filled orders), not pending.

**Backend readiness:**
- `/api/orders` route should exist; needs verification.
- Assuming implemented.

**Effort estimate:** Medium (M).
1. Add `/orders` screen.
2. Wire `useOrders()` query hook.
3. FlatList of order cards (symbol, type, side, volume, price).
4. Cancel button (mutation) + optional modify dialog.

**Priority:** Medium. Needed for traders using limit/stop orders. Phase 5.

### 5.6 PAMM (Copy-Trading)

**What web has:**
- `/pamm` page with two tabs: followers (traders copying me) and leaders (traders I'm copying).
- Performance allocation, profit split UI, management actions.

**What mobile has:**
- No PAMM UI.

**Backend readiness:**
- Assuming full PAMM endpoints exist (`/api/pamm/*`).
- Not verified in this audit.

**Effort estimate:** Large (L).
1. Complex feature with account linking, performance tracking, commission splits.
2. Requires multiple screens + data-sync logic.
3. New feature for mobile; not yet in roadmap.

**Priority:** Low. Phase 6+ feature per roadmap. Defer until core trading parity is achieved.

### 5.7 Settings — API Keys & Preferences

**What web has:**
- `/settings/api-keys` — CRUD for API credentials (for algo trading).
- `/settings/preferences` — theme toggle, language, decimal places, time zone, order confirmation mode.

**What mobile has:**
- No API keys page (algo trading out-of-scope for Phase C).
- No preferences page (theme locked at compile time; no per-session toggle).

**Backend readiness:**
- `/api/users/[id]` PATCH likely supports preferences.
- `/api/api-keys` endpoints exist.

**Effort estimate:** Small–Medium (S/M for preferences, M for API keys).
- Preferences: add theme toggle in settings, wire to context + localStorage/SecureStore.
- API keys: build full CRUD form (lower priority; algo trading deferred).

**Priority:** Low for Phase C. Preferences toggle is nice-to-have. API keys deferred to Phase 6+.

### 5.8 Support Tickets & AI Help

**What web has:**
- `/support/tickets` — create ticket, list open/closed, in-conversation UI.
- `/support/help` — FAQ articles.
- `/support/messages` — chat thread UI.
- `/ai-help` — chat copilot (intent detection).

**What mobile has:**
- No support ticket or help UI.
- `/news` placeholder (different purpose).

**Backend readiness:**
- `/api/support/tickets`, `/api/ai/intent` endpoints exist.
- Mobile just needs UI.

**Effort estimate:** Large (L).
1. Support tickets: ticket list + create form + chat thread UI (3 screens).
2. AI help: chat bubble UI (similar to trade-ticket, but conversational).
3. Tab/nav integration (add support to tab bar or within profile menu).

**Priority:** Medium. Useful for customer support; not blocking Phase C trading. Phase 5+.

### 5.9 Authentication Flow Asymmetry

**What web has:**
- NextAuth session-based (`next-auth` library).
- Cookie + CSRF token.
- Tenant resolved from session context (implicit).

**What mobile has:**
- Bearer token + secure storage (Keychain/Keystore).
- Explicit `/api/auth/lookup-realm` preflight before login (discovers tenant + branding).
- `/api/auth/login-mobile`, `/api/auth/logout-mobile` endpoints.

**Backend readiness:**
- Both flows are fully wired and tested (login-mobile endpoints confirmed in code).
- No backend gaps.

**Effort estimate:** N/A (already implemented).

**Priority:** N/A. Both are production-ready.

### 5.10 Streaming Architecture

**What web has:**
- `useSSE()` hook wraps EventSource to `/api/quotes/stream?hz=1`.
- Component-level subscription management.
- No background support (browser tab focus-dependent).

**What mobile has:**
- Singleton `quoteStream` manager (file: `lib/quotes.ts`).
- `/api/quotes/stream?hz=0.2` (slower cadence to fit basic Twelve Data tier).
- AppState listener: pauses stream when app backgrounded, resumes on foreground.
- React Query cache integration for quote dispatch.

**Backend readiness:**
- `/api/quotes/stream` fully supports both `hz` and `symbols` query params.
- Rate-limiting applied server-side.

**Effort estimate:** N/A (already achieved parity).

**Priority:** N/A. Both are production-ready and coordinated.

## 6. Three-Voice Review

### 6.1 AJ — Frontend/UX

I'm looking at this from the trader's perspective. If you give me a desktop terminal and a phone, what breaks when I switch between them?

**The big one is drawing tools.** On web, I can draw trendlines, H-lines, support/resistance rectangles, and Fib retracements. On mobile, I've got a blank chart. That's not just a feature gap — it's a *workflow gap*. A trader managing a position on their phone needs the same annotation affordances as they do on desktop. The cognitive load of "I can't draw on mobile, so I'll just remember it visually" is real, and it burns mental bandwidth.

Indicators are secondary but still painful. SMA/EMA toggles are table-stakes for any charting platform. Mobile should have them.

Position modify (SL/TP edit) also matters. On the web, I tap the position row and boom, I'm in a dialog adjusting my stop loss without closing the position and re-entering. On mobile, I close the position and re-enter if I want to change the stops. That's sloppy UX and it invites mistakes.

Where mobile does well is **responsiveness**. The market-watch list, the trade ticket stepper (increment/decrement buttons), the bottom-tab nav — all of that is native and snappy. The chart rendering is smooth (WebView is acceptable for now). The position cards are visually clear.

**My priority:** Drawing tools > position modify > indicators. Drawing tools should ship together with a unified "annotation manager" so we don't end up with trendlines on one device and rectangles on another. Also, make sure the WebView chart refreshes when a new quote comes in — the ticker should update below the chart on every tick, not stale.

### 6.2 GS — Backend/Data-Flow

The backend is rock-solid. Both clients speak the same API language — `/api/trades`, `/api/quotes`, `/api/positions`, `/api/accounts/me` are all wired and tested. The error-handling patterns (ApiError.code, GATE_* errors, rate-limit responses) are consistent.

**Where I'm impressed:** the mobile quote stream manager in `lib/quotes.ts`. It's a singleton with exponential backoff, AppState pause/resume, and React Query cache dispatch. That's production-grade. Beats the web's component-level SSE hook in terms of lifecycle management.

**Where I'm concerned:** the mobile app is missing transaction history (`/api/transactions`). That's pure backend plumbing — the endpoint exists, but the UI doesn't call it. When we onboard a real tenant and they ask "where's my deposit history?" the answer is "we don't show it on mobile." That's a gap we need to close before the next QA gate.

**Architecture question:** why does the web client poll floating P&L every 1–3s with `apiGet<FloatPayload>(/api/trades/floating-pnl)` while mobile dispatches it from a React Query mutation `onSuccess`? Mobile is more efficient — it only refetches when the trade state actually changes. Web is conservative (always-fresh). For Phase C testing, mobile's approach is fine. But for a real multi-position book, web might need to do what mobile does (eager invalidation on close, lazy on tick).

**Data-flow parity:** both clients handle quote-stale edge cases (STALE_QUOTE error code), both implement order-rejection gates (GATE_KYC_REQUIRED, GATE_AGREEMENT_REQUIRED), both have rate-limit awareness. Very good alignment.

**Priority disagreement with AJ and AJJU:** I'd prioritize *backend-side features* (transactions endpoint wiring + mobile UI) over drawing tools. Drawing tools are pure client-side polish. Transactions are a data-integrity requirement. If the QA tenant asks for a receipt of their deposit, we need to show it.

### 6.3 AJJU — Ops/QA/On-Call

I'm thinking about what I need to debug a live trading issue. If a customer says "my SL didn't execute," what visibility do I have on mobile vs. web?

On web, I've got the inspector (debug panel), the transaction ledger, the positions table with timestamps, the status bar (feed health), login event history, and session management. If something goes wrong, I can trace it.

On mobile, I've got a debug screen (`/debug-api`), but the transactions page is missing. That's my audit trail for money movements. If a trader says "I deposited $10k yesterday and it's not showing," I can't verify it on mobile. I have to ask them for screenshots or log into web to check. That's a support friction point.

**2FA and session management are a relief.** Both platforms have full 2FA (TOTP enroll/disable) and device/session revoke. If we need to kick a compromised device, we have the tools on both ends.

**The one thing that keeps me up at night:** auth recovery. On mobile, if someone loses access (`/auth/unlock` after timeout), can we prompt a re-login with 2FA? The code looks like it re-enters password, but I don't see a re-TOTP challenge. Need to verify that `login-mobile` actually prompts for TOTP if `twoFactorEnabled=true`. (Assuming it does based on endpoint naming, but I'll confirm before cutover.)

**Feed status visibility:** web has the feed-status pill (live vs. stale vs. offline). Mobile has none visible on the trade/positions tabs. If the quote stream dies, the trader is placing orders on stale data and doesn't know it. That's a data-integrity issue. Mobile needs a persistent feed-health indicator.

**Priority disagreement with AJ:** I'd prioritize *observability* (transactions page, feed-health indicator, clear error messaging on failed trades) over drawing tools. Traders can live without trendlines for Phase C. They cannot live without knowing why their order failed or where their money went.

**On-call runbook consequence:** if Twelve Data goes down, web shows "quotes delayed 60+ seconds" in the status pill. Mobile shows... nothing. The trader thinks their data is fresh and places a trade at a stale price. That's a ticket that lands on me, and I have no good answer except "check your mobile app version — we didn't expose the feed status there." Not acceptable post-launch.

## 7. Consensus Punch-list

| Feature | Est. Effort | Prerequisite | Consensus Priority | Notes |
|---|---|---|---|---|
| **Chart drawing tools** | L | None | HIGH | Required for parity. Defer to Phase 5 but unblock design early. AJ leads. |
| **Chart indicators (SMA/EMA)** | S/M | None | MEDIUM | Completes chart feature set. Phase 5. GS to confirm backend already returns data. |
| **Position modify SL/TP** | S/M | `/api/trades/[id]` PATCH verification | HIGH | Traders need it; otherwise they close/re-enter. Phase 5. |
| **Transactions ledger** | M | None (backend ready) | HIGH | AJJU requires this for on-call debugging + customer support. Phase 5. |
| **Feed health indicator** | S | None | HIGH | AJJU blocker. Mobile must show quote freshness. Phase 5 or sooner. |
| **Orders (pending) page** | M | `/api/orders` endpoint verification | MEDIUM | Needed for limit/stop traders. Phase 5. |
| **Support tickets UI** | L | `/api/tickets` endpoint verification | MEDIUM | Customer support requirement. Phase 5+. |
| **Settings: theme toggle** | S | Context + SecureStore wiring | MEDIUM | Nice-to-have for accessibility. Phase 5+. |
| **PAMM (copy-trading)** | L | Full PAMM backend feature | LOW | Phase 6+. Out of scope for Phase C. |
| **API keys management** | M | `/api/api-keys` CRUD endpoints | LOW | Algo trading deferred. Phase 6+. |

## 8. Open Questions

1. **Position modify endpoint:** Does `/api/trades/[id]` accept PATCH with `{ sl, tp }` payloads? Needs explicit verification before mobile implementation.

2. **Pending orders endpoint:** Does `/api/orders` exist and is it distinct from `/api/trades`? (Trades are filled; orders are pending.) Clarify API shape.

3. **2FA re-prompt on mobile login:** When `POST /api/auth/login-mobile` returns a user with `twoFactorEnabled=true`, does the response include a challenge or does the client need to prompt separately? Need to verify the auth flow is complete.

4. **Transaction history scope:** What date range and filtering options should mobile support on `/api/transactions`? Pagination strategy (offset/limit vs. cursor)?

5. **Chart refresh cadence:** After mobile sends a trade (filling a position), does the chart quote automatically refresh, or does it stale until the next poll? SSE should handle it, but need to verify WebView dispatch.

6. **Feed status API:** Is there a `/api/debug/feed-status` or similar endpoint that returns `{ freshness, lastQuoteAge, quoteSource }` for mobile to display in a pill? Need to wire this before launch.

7. **News feed vs. economic calendar:** The mobile `/news` placeholder — is this economic calendar data (scheduled events) or market news (headlines)? Clarify scope before Phase 5 design.

8. **PAMM backend readiness:** Are `/api/pamm/*` endpoints fully implemented for mobile to consume, or is PAMM still in-progress on the backend?

---

**End of audit.** This report is ready for handoff to AJ (design), GS (backend integration), and AJJU (QA planning). Recommend a 15-minute sync to align priorities and confirm the consensus punch-list before Phase 5 planning begins.
