# AeroNex Mobile — 12-Week Implementation Roadmap

**Today (2026-06-06):** Foundation laid (this scaffold).
**Target App Store + Play Store submission:** 2026-08-29 (12 weeks).
**Target public release:** 2026-09-15 (after store review ~2 weeks).

## Team assumption

- 1 senior React Native engineer (lead)
- 1 mid React Native engineer
- 1 designer (part-time, Figma)
- AJ/GS/AJJU on backend additions + ops

Solo path (one engineer) doubles every timeline below.

---

## Phase 0 — This scaffold (DONE 2026-06-06)

- Project structure
- Theme tokens matching web
- API client + session + biometric unlock
- Quote stream (SSE) manager
- Navigation skeleton (auth + tabs)
- Login + unlock + 5 tab screens scaffolded
- Trade ticket flow
- Chart screen with lightweight-charts MVP
- Push notification lib stub
- Architecture decision record

**Verification:** `npm install && npm run start` lands in a runnable scaffold. Login is mocked against production `aeronex-api` (real account).

---

## Phase 1 — Weeks 1–2 — Authentication hardening

**Goal:** Real users can sign in, stay signed in across cold starts, and recover access.

- [ ] Backend: `POST /api/auth/login-mobile` — returns JWT (not cookie) for mobile clients
- [ ] Backend: `POST /api/auth/refresh-mobile` — rotate refresh token
- [ ] Backend: `POST /api/auth/lookup-realm` — pre-flight branding
- [ ] Backend: `POST /api/auth/logout-mobile` — invalidate refresh on server
- [ ] Mobile: Forgot password flow (reuses /api/auth/forgot-password)
- [ ] Mobile: Reset password via deep link `aeronextrader://reset-password/[token]`
- [ ] Mobile: Biometric enrollment opt-in on first successful login
- [ ] Mobile: Locked screen after 5min background (already in session.tsx)
- [ ] Mobile: Account locked banner if backend returns 423
- [ ] Mobile: 2FA TOTP entry screen (already stubbed in login)

**Acceptance:** A real `athbusinesslive@gmail.com` user can install the dev build, sign in, background the app, return after 6 minutes, unlock with Face ID, see their dashboard.

---

## Phase 2 — Weeks 3–4 — Trading core

**Goal:** Users can see live quotes, view charts, and submit market orders.

- [ ] Backend: confirm `/api/quotes/stream` works for mobile JWT auth
- [ ] Backend: `/api/symbols/lookup?q=` for symbol search
- [ ] Mobile: Symbol search modal (debounced, paginated)
- [ ] Mobile: Watchlist persistence (server-side via new `/api/me/watchlist` endpoint)
- [ ] Mobile: Chart timeframe + indicators selector (lightweight-charts adds RSI, MACD, MA out of box)
- [ ] Mobile: Trade ticket submit → POST /api/trades (DONE in scaffold)
- [ ] Mobile: Pending orders (LIMIT, STOP) UI
- [ ] Mobile: Position-close action with confirmation
- [ ] Mobile: Trade history with infinite scroll
- [ ] Mobile: One-click trade mode toggle
- [ ] Mobile: Quote freshness pill (port from web `feed-status-pill.tsx`)

**Acceptance:** A user can search for XAUUSD, add it to watchlist, view the 1h chart with RSI, place a 0.01 lot BUY order with SL/TP, see it appear in positions, close it from positions, and see the realized P&L in history.

---

## Phase 3 — Weeks 5–6 — Account, money, KYC

**Goal:** Users can manage their account, deposit/withdraw, and complete KYC.

- [ ] Mobile: Account switcher dropdown (multi-account users)
- [ ] Mobile: Account stats card (Balance, Equity, Margin Used, Free Margin, Margin Level)
- [ ] Mobile: Deposit screen — bank wire details + crypto QR codes + card flow
- [ ] Mobile: Withdrawal screen — to bank + to crypto wallet
- [ ] Mobile: Internal transfer between accounts
- [ ] Mobile: Transaction history with filter (deposits / withdrawals / transfers / fees)
- [ ] Mobile: KYC submission flow — camera capture + photo library + PDF picker
  - Reuses the auth proxy at `/api/uploads/[id]` we built in web
  - File upload via expo-image-picker + expo-document-picker
- [ ] Mobile: KYC status banner on home if PENDING / REJECTED / requires more docs

**Acceptance:** New user can install, sign up (web link), come back to mobile, see KYC banner, capture passport + utility bill with phone camera, submit, and broker approves via existing broker portal.

---

## Phase 4 — Weeks 7–8 — Notifications + deep linking + i18n

**Goal:** Production-quality user engagement.

- [ ] Backend: `DevicePushToken` Prisma model + `/api/me/push-token` endpoints
- [ ] Backend: Notification outbox pattern — when order fills, write to `PushQueue`, worker calls Expo Push API
- [ ] Backend: Notification preferences per user (which categories opted in)
- [ ] Mobile: Permission prompt with rationale screen (App Store guideline)
- [ ] Mobile: Notification preferences screen
- [ ] Mobile: Deep link handler — every push type maps to a screen
  - order.filled → /(app)/positions
  - price.alert.hit → /(app)/chart/[symbol]
  - margin.warning → /(app)/positions (with red banner)
  - kyc.approved → /(app)/(tabs)/profile
- [ ] Mobile: Price alerts CRUD UI
- [ ] Mobile: News feed (reuse `/api/notices` from backend)
- [ ] Mobile: i18n strings extraction for all UI text → en.json
- [ ] Mobile: Arabic translation + RTL layout pass (forceRTL on Arabic select)

**Acceptance:** User receives order-fill push on lock screen, taps it, app opens straight to Positions. User sets a price alert on EURUSD at 1.10, gets push when triggered. Arabic-speaking user can switch language and the entire UI flips correctly.

---

## Phase 5 — Weeks 9–10 — Polish + performance + chart upgrade

**Goal:** App feels MT5-grade, not "first beta."

- [ ] Procure TradingView Charting Library Pro license (do this in week 1 — review takes weeks)
- [ ] Mobile: Replace `lightweight-charts` MVP with TradingView Pro Charting Library
- [ ] Mobile: Native chart gestures (pinch-zoom, two-finger pan, double-tap fit)
- [ ] Mobile: Performance pass — Hermes precompiled bytecode, Reanimated 3 for all transitions, FlatList getItemLayout for watchlist
- [ ] Mobile: Accessibility pass — VoiceOver labels, dynamic type scaling, color-blind-safe BUY/SELL colors (option toggle)
- [ ] Mobile: Crash-free target: 99.5% (Sentry monitoring)
- [ ] Mobile: Empty states + skeleton loaders for every screen
- [ ] Mobile: Pull-to-refresh on every list
- [ ] Mobile: Haptic feedback consistency (tested with iOS Taptic, Android vibration)
- [ ] Mobile: Dark/light mode toggle (defaults to dark — match web)

**Acceptance:** Lighthouse-equivalent audit ≥ 95% accessibility. App runs at 60fps on a 2020 Samsung Galaxy A52. Mean time between crashes > 100 sessions.

---

## Phase 6 — Week 11 — Beta + staged rollout

**Goal:** Real broker + 20 trader testers exercise the full app.

- [ ] EAS Build: Production iOS + Android builds
- [ ] EAS Submit: Upload to TestFlight (iOS)
- [ ] Play Console: Upload to Internal Testing track (Android)
- [ ] Invite Rahmah Box broker + 20 client testers
- [ ] Bug triage daily, ship hotfixes via EAS Update (no store re-review)
- [ ] Telemetry dashboard: install → sign-in → first trade conversion funnel
- [ ] Crash + ANR investigation
- [ ] Performance regression check vs Phase 5 baseline

**Acceptance:** All 20 testers can sign in, place a trade, receive a push for the fill, and view the trade in history without a single bug report meeting "must fix to ship" criteria.

---

## Phase 7 — Week 12 — App Store + Play Store submission

**Goal:** Submitted. Now we wait on Apple + Google.

- [ ] App Store screenshots (5 sizes — iPhone 6.7", 6.5", 5.5", iPad 12.9", 11")
- [ ] Play Store screenshots (phone, 7" tablet, 10" tablet)
- [ ] App icon final review (1024x1024 for App Store)
- [ ] App Store description + keywords (financial app reviewers are strict)
- [ ] Privacy policy URL (must match in-app text + store listing)
- [ ] Data safety form (Play Store) + App Privacy form (App Store)
- [ ] Financial services compliance statement
- [ ] Demo account credentials for App Store reviewer (Phase C-Test or dedicated reviewer account)
- [ ] EAS Submit both stores
- [ ] Status monitoring: average review time ~2-4 weeks for financial apps

**Acceptance:** Submission accepted into review on both stores. Reviewers can sign in with provided demo creds. Status moves out of "Waiting for Review" into "In Review" within 48 hours.

---

## Post-launch (weeks 13+)

- Copy trading
- MAM/PAMM follower UI
- Advanced order types (OCO, trailing stop)
- Tablet layouts
- Apple Watch / Wear OS companion (price alerts only)
- Widget support (iOS 14+ home-screen P&L widget)
- Siri Shortcuts ("Hey Siri, what's my EURUSD position?")
- App Clip / Instant App for the marketing site → install funnel

---

## Critical path

The path that drives ship date:
1. TradingView Pro license procurement (start week 1 — DO NOT defer)
2. Backend auth changes (Phase 1 — blocks all mobile auth)
3. Push notification backend (Phase 4 — but needs database migration)

Slip any of these and the timeline slips proportionally.

---

## Definition of done — v1.0 release

The app ships to public stores when:
- ✅ Sign in + Sign out work end-to-end
- ✅ User can view live quotes for 100+ symbols
- ✅ Chart loads in < 2 seconds on mid-range Android
- ✅ User can place market BUY + SELL orders with SL/TP
- ✅ User can close positions
- ✅ User receives push for order fills, margin warnings, KYC decisions
- ✅ User can submit KYC documents via camera or photo library
- ✅ User can deposit + withdraw via at least one method (bank wire)
- ✅ Arabic RTL layout works on every screen
- ✅ App passes App Store + Play Store financial app review
- ✅ Crash-free sessions > 99.5% in 7-day window
- ✅ Sentry dashboards green
- ✅ Backup biometric → password fallback works on every device tested

If any of those slip, we don't ship.
