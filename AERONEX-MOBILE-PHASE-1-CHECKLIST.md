# AeroNex Mobile — Phase 1 Completion Checklist

**Audience:** Gaurav, AJ, GS, AJJU
**Goal:** Make the mobile preview a functional MT5/TradingView-grade client app for Rahmah Box traders end-to-end — not a UI prototype with mocked data.
**Reference apps:** MT5 mobile, TradingView mobile, KuCoin, Capital.com mobile, Vantage.
**Source of truth:** ATH-Trader/CLAUDE.md (env, tenants, providers, BRK-1001 facts).
**Generated:** 2026-06-09 — from an audit of the actual mobile codebase + aeronex-api file system.

---

## Section A — Current state audit

### A.1 What's done on mobile (`aeronex-mobile-v2/`)

| Surface | Status | Notes |
|---|---|---|
| SDK 54 scaffold + EAS Update pipeline | ✅ | Preview link working on iPhone Expo Go |
| Theme tokens (dark, brand red, MT5 buy/sell colors) | ✅ | `src/theme/tokens.ts` mirrors web client |
| AeroNex brand logo (glyph + wordmark + tile variants) | ✅ | Extracted from `aeronex-client-terminal/public/aeronex-logo.svg` |
| Login (two-step Apple-style) | ✅ | Real `lookup-realm` call works, password step ready for `login-mobile` |
| Unlock (biometric Face ID/Touch ID) | ✅ | UI done, real session check works |
| Tabs scaffolding (Trade / Positions / History / Wallet / Profile) | ✅ | All 5 tabs render with proper MT5 layout |
| Trade tab — Market Watch | ⚠️ Mocked | UI complete, `MOCK_WATCHLIST` not yet `/api/quotes` |
| Positions tab | ⚠️ Mocked | UI complete, `MOCK_POSITIONS` not yet `/api/positions` |
| History tab | ⚠️ Mocked | UI complete, filter chips work |
| Wallet tab | ⚠️ Mocked | UI complete, no tile navigation wired |
| Profile tab | ✅ | Reads real session.user.email when authenticated |
| Chart screen | ⚠️ Demo data | Lightweight-charts WebView, candles are random |
| Trade ticket modal | ⚠️ No-op submit | UI complete, doesn't yet hit `/api/trades` |
| Shared UI primitives | ✅ | Button, Card, Pill, PriceText, Row, EmptyState, ScreenHeader, SafeScreen, Logo |
| Session provider (Keychain + 5-min background lock) | ✅ | Wired to existing `api-client.ts` |
| Quote stream manager (SSE) | ⚠️ Not subscribed | Class exists but no screen calls `subscribe()` yet |
| Push notification stub | ⚠️ Inert | Channel taxonomy defined; permission request never fires |
| Real JetBrainsMono fonts | ❌ | 0-byte stubs; system font fallback in use |

### A.2 API endpoints — what the mobile expects vs what aeronex-api has

| Mobile call site | Endpoint | Backend status |
|---|---|---|
| `lookupRealm()` | `POST /api/auth/lookup-realm` | ✅ Built (deploy pending) |
| `loginWithPassword()` | `POST /api/auth/login-mobile` | ✅ Built (deploy pending) |
| `logout()` | `POST /api/auth/logout-mobile` | ❌ Not built |
| Session cold-start re-auth + every protected call | `GET /api/me` | ⚠️ Exists but NextAuth-cookie-only (needs Bearer support) |
| Push token register | `POST /api/me/push-token` | ❌ Not built |
| Push token unregister | `DELETE /api/me/push-token` | ❌ Not built |
| Live quotes (REST) | `GET /api/quotes` | ✅ Exists (Bearer support TBD) |
| Live quotes (SSE) | `GET /api/quotes/stream` | ✅ Exists (Bearer support TBD) |
| Chart OHLC | `GET /api/ohlc` | ✅ Exists (Bearer support TBD) |
| Open positions | `GET /api/positions` | ❌ Not built |
| Place trade | `POST /api/trades` | ✅ Exists (Bearer support TBD) |
| Close position | `POST /api/trades/close` | ❌ Not built |

### A.3 Database / schema

| Item | Status |
|---|---|
| `Session` model (NextAuth) | ✅ Already used by web — can be reused for mobile Bearer auth |
| `User.lastLoginAt / lastLoginIp / lastLoginUa` | ✅ Exist |
| `Tenant.brandingHints` JSON column | ❌ Not in schema (mobile currently expects this; returning `{}` for now) |
| `RefreshToken` model | ❌ Not built — using session token TTL for now (24h) |
| `DevicePushToken` model | ❌ Not built |
| `NotificationPreference` model | ❌ Not built |
| `PushQueue` model | ❌ Not built |

### A.4 Mobile-side missing screens

| Screen | Status | Priority |
|---|---|---|
| Forgot password | ❌ | Medium |
| KYC document upload (camera + photo library + PDF) | ❌ | High (for live trading) |
| Deposit (bank wire details + crypto QR + card) | ❌ | High |
| Withdraw (to bank + crypto) | ❌ | High |
| Internal transfer between accounts | ❌ | Medium |
| Account switcher modal | ❌ | Medium |
| Change password | ❌ | Medium |
| 2FA enrollment + QR code | ❌ | High (compliance) |
| Active devices list + revoke | ❌ | Medium |
| Notification preferences | ❌ | Medium |
| Language picker (Arabic RTL) | ❌ | Low (Phase 4) |
| Price alerts CRUD | ❌ | Medium |
| News feed | ❌ | Low |
| About / Terms / Privacy | ❌ | Low |

### A.5 Native modules / build pipeline

| Capability | Works on Expo Go? | Works on Dev Build? | Status |
|---|---|---|---|
| Splash + status bar | ✅ | ✅ | Live |
| Theme switching | ✅ | ✅ | Live |
| Keychain via expo-secure-store | ✅ | ✅ | Live |
| Biometric via expo-local-authentication | ✅ | ✅ | Live |
| Haptics | ✅ | ✅ | Live |
| WebView charts | ✅ | ✅ | Live |
| Push notifications | ❌ no | ✅ | Blocked on dev build |
| Camera (KYC capture) | ⚠️ photo library only | ✅ | Blocked on dev build |
| App icon + splash branding | ❌ Expo Go shows Expo logo | ✅ | Blocked on dev build |
| Custom JetBrains Mono font | ⚠️ system fallback now | ✅ | Add real TTFs |
| Background tasks / quote stream pause | ✅ | ✅ | Live (AppState listener) |
| App Store / Play Store distribution | ❌ | Required | Production builds — Phase 6+ |

---

## Section B — Decisions needed before more code

Three big architectural calls. These need AJ/GS/AJJU input before we ship the next set of endpoints.

### B.1 Auth token model — JWT vs Session row

Current choice: **reuse `Session` table** (NextAuth's existing model) with Bearer token = `Session.sessionToken`.

Pros: zero schema migration, leverages existing session cleanup, instant revoke via row delete.
Cons: server-side lookup on every request (no stateless validation), needs CORS-aware Bearer middleware on every protected route.

Alternative: JWT access token + opaque refresh token in new `RefreshToken` table. Stateless validation per-request. More work but cleaner long-term.

**Recommendation:** Ship Session-row path now (10 lines of code, no migration). Move to JWT in v0.4 once we have ≥3 concurrent mobile users.

### B.2 Mobile vs web API — separate routes or unified?

Current path: every mobile-only endpoint suffixed with `-mobile` (`/api/auth/login-mobile`, `/api/auth/logout-mobile`). Web endpoints stay untouched.

Alternative: Have ONE `/api/auth/login` that accepts both cookie-session AND Bearer-token, returns Set-Cookie OR JSON token based on `Accept` header.

**Recommendation:** Keep them separate. Easier to reason about, easier to add rate limiting per-channel, easier to deprecate one without breaking the other. Slightly more code surface but clearer ownership.

### B.3 When do we move off Expo Go to a development build?

Expo Go works for UI smoke tests. It does NOT work for:
- Push notifications (`expo-notifications` requires dev build with APNs/FCM creds)
- Real app icon on iPhone home screen
- Real splash screen
- TestFlight / Play Store distribution

**Recommendation:** Move to EAS Build dev profile when we ship Phase 1 backend endpoints. Today's preview URL works for visual review; the next milestone (working login + live quotes on Trade tab) is when we move to dev build for AJ/GS/AJJU to install.

---

## Section C — Phase 1 implementation checklist (in order)

Each item: file path, owner, est. hours, dependencies. Once these are green, the mobile app is a real trader client, not a UI preview.

### C.1 Backend (aeronex-api) — 6 endpoints, ~8 hours total

- [ ] **C.1.a Deploy `/api/auth/lookup-realm`** ← already written, needs commit + push.
  Path: `src/app/api/auth/lookup-realm/route.ts`
  Owner: Gaurav (single command).
  Test: `curl POST {email}` → 200 with tenant info.

- [ ] **C.1.b Deploy `/api/auth/login-mobile`** ← already written, needs commit + push.
  Paths: `src/app/api/auth/login-mobile/route.ts` + `src/lib/mobile-auth.ts`
  Owner: Gaurav (single push).
  Test: `curl POST {email, password}` → 200 with `{ token, refreshToken, user, tenant }`.

- [ ] **C.1.c Add `/api/auth/logout-mobile`**
  Body: `{ token: string }`. Deletes Session row. Always returns `{ ok: true }`.
  Owner: AJ. 20 min.

- [ ] **C.1.d Patch `/api/me` to accept Bearer + cookie**
  Currently web-only (cookie). Add a `readMobileAuth(req)` fallback that resolves Session via Bearer. Returns existing `{ user, tenant }` shape.
  Owner: GS. 45 min.

- [ ] **C.1.e Patch `/api/quotes`, `/api/quotes/stream`, `/api/ohlc`, `/api/trades` for Bearer**
  Wrap each handler with the same dual auth helper. Tested with mobile bundle.
  Owner: GS + AJJU split. 1.5 hours.

- [ ] **C.1.f Add `/api/positions`**
  Reads from `prisma.position` (or whatever the broker portal uses) scoped to `req.auth.userId`'s default account. Returns array.
  Owner: AJJU. 1 hour.

- [ ] **C.1.g Add `/api/trades/close`**
  Body: `{ positionId, volume? }`. Returns updated position or close fill.
  Owner: AJJU. 1 hour.

### C.2 Mobile (aeronex-mobile-v2) — swap mocks for real data, ~6 hours

After backend C.1.d is live, mobile screens that read `/api/me` work. After C.1.e, the rest of the live data flows in.

- [ ] **C.2.a Remove the `app/index.tsx` TEMP redirect**
  Restore session-aware redirect that goes to `(auth)/login` or `(app)/(tabs)/trade`.

- [ ] **C.2.b Wire `AccountStrip` to real `/api/me` data**
  Replace `MOCK_ACCOUNT` with `useQuery({ queryKey: ['me'], queryFn: () => apiGet('/api/me') })`.

- [ ] **C.2.c Wire Trade tab Market Watch to `/api/quotes`**
  Replace `MOCK_WATCHLIST` with a `useQuery` polling `/api/quotes?symbols=` + SSE subscription from `quoteStream.subscribe()` for live tick updates.

- [ ] **C.2.d Wire Positions tab to `/api/positions`**
  Same pattern. Mock data file becomes unused.

- [ ] **C.2.e Wire Trade ticket submit to `POST /api/trades`**
  Currently just shows a success haptic. Real implementation: POST `{ symbol, side, volume, sl?, tp? }`. On 200, dismiss + navigate to Positions.

- [ ] **C.2.f Wire Close button on Position card to `/api/trades/close`**

- [ ] **C.2.g Wire Chart screen to `/api/ohlc`**
  Replace random JS-generated candles with real data from backend. Refetch on timeframe change.

- [ ] **C.2.h Add empty-state and error-state handlers to every screen**
  Use existing `EmptyState` component when API returns `[]`. Show `ErrorView` (not yet built — add to wave below) on `useQuery.isError`.

### C.3 Production polish — 3 hours

- [ ] **C.3.a Install real JetBrainsMono Regular + Bold TTFs**
  Replace 0-byte stubs at `assets/fonts/`. Download from JetBrains.

- [ ] **C.3.b Add ErrorView shared component**
  Mirror of `EmptyState` with retry button. Use across all `useQuery` consumers.

- [ ] **C.3.c Add skeleton loaders**
  Shimmer placeholders for Market Watch rows, Position cards, transaction list while data is in-flight.

- [ ] **C.3.d Remove `_template_backup/` directory + unused template `components/`**
  Cleanup.

- [ ] **C.3.e Remove `app/index.tsx` TEMP bypass + verify** (overlap with C.2.a)

- [ ] **C.3.f Add Sentry DSN + initialize on app start**
  Catch unhandled errors in prod for AJ to triage.

### C.4 Development build (EAS Build) — Phase 1.5 — 4 hours

Required for push notifications, real app icon, TestFlight.

- [ ] **C.4.a `eas build:configure`**
- [ ] **C.4.b iOS development profile signing certs**
- [ ] **C.4.c Android development APK**
- [ ] **C.4.d Install on Gaurav + AJ + GS iPhones via TestFlight Internal**
- [ ] **C.4.e Push notification APNs key setup in Apple Developer Portal**
- [ ] **C.4.f Add APNs + FCM creds to EAS credentials**

### C.5 Push notifications backend — Phase 4 of original roadmap — 6 hours

Blocks "user receives push when their order fills" — the killer demo moment.

- [ ] **C.5.a `DevicePushToken` Prisma model + migration**
- [ ] **C.5.b `NotificationPreference` model + migration**
- [ ] **C.5.c `PushQueue` model + migration**
- [ ] **C.5.d `POST /api/me/push-token` register endpoint**
- [ ] **C.5.e `DELETE /api/me/push-token` unregister endpoint**
- [ ] **C.5.f Cron worker that dequeues `PushQueue` and POSTs to Expo Push API**
- [ ] **C.5.g Hook into existing order-fill / margin-call / KYC-status code paths to enqueue push**

### C.6 KYC + money flows — 6 hours

- [ ] **C.6.a KYC submission screen** (camera + photo library + PDF picker via `expo-image-picker` + `expo-document-picker`)
- [ ] **C.6.b Deposit screen** (bank wire details + crypto QR codes by tenant)
- [ ] **C.6.c Withdraw screen** (to bank + to crypto wallet, with KYC tier gating)
- [ ] **C.6.d Internal transfer screen** (between user's accounts)
- [ ] **C.6.e Tenant payment provider configuration UI in broker portal** (out of mobile scope — adjacent)

### C.7 Production hardening before App Store submission — 8 hours

- [ ] **C.7.a Rate limit `/api/auth/login-mobile`** (5/min per IP, 3/min per email)
- [ ] **C.7.b Add audit log entry for every login attempt** (success + failure)
- [ ] **C.7.c Lock account after 5 failed mobile logins** (need `lockedUntil` field on User)
- [ ] **C.7.d Add `RefreshToken` model + rotation** (replace single-session approach)
- [ ] **C.7.e i18n strings extraction + en.json**
- [ ] **C.7.f Arabic RTL pass with `i18n-js` + `expo-localization`**
- [ ] **C.7.g Accessibility audit** (touch target sizes, VoiceOver labels, color contrast)
- [ ] **C.7.h Privacy policy + Terms of Service URLs + in-app screens**
- [ ] **C.7.i App Store screenshots in 3 device sizes** (per `MOBILE-STORE-SUBMISSION.md`)
- [ ] **C.7.j Apple Developer + Google Play Console enrollment** ($99/yr + $25)
- [ ] **C.7.k TestFlight beta with 20 testers**
- [ ] **C.7.l App Store / Play Store submission for financial-app review** (2–4 weeks)

---

## Section D — Suggested first-week sprint

Pick the smallest chunk that gets the mobile from "looks like an app" to "is an app."

**Sprint goal:** A Rahmah Box trader can install Expo Go, open the link, log in with real credentials, see their real account balance + live EURUSD quote, place a 0.01 lot market order, and see the resulting position appear.

**Items in scope (ordered):**

1. C.1.a — deploy `lookup-realm`
2. C.1.b — deploy `login-mobile`
3. C.1.c — `logout-mobile`
4. C.1.d — patch `/api/me` for Bearer
5. C.1.e — patch `/api/quotes` + `/api/trades` for Bearer
6. C.1.f — add `/api/positions`
7. C.1.g — add `/api/trades/close`
8. C.2.a — restore real auth redirect on mobile
9. C.2.b — wire AccountStrip
10. C.2.c — wire Market Watch to real quotes
11. C.2.d — wire Positions
12. C.2.e — wire trade submit
13. C.2.f — wire close

**Total: ~14 hours of work, split as:**

| Engineer | Items | Hours |
|---|---|---|
| Gaurav | C.1.a + C.1.b commit + push; C.2.a-f wiring | 4 |
| AJ | C.1.c + C.1.d + half of C.1.e | 3 |
| GS | Other half of C.1.e + skeleton/Error UI components | 3 |
| AJJU | C.1.f + C.1.g | 2 |
| Joint review + smoke test | All hands | 2 |

**Definition of done for the sprint:**

- [ ] `curl POST /api/auth/lookup-realm` returns 200 for a known CLIENT email
- [ ] `curl POST /api/auth/login-mobile` returns a working session token
- [ ] `curl GET /api/me -H 'Authorization: Bearer <token>'` returns user + tenant
- [ ] Mobile login on Expo Go succeeds end-to-end and lands on Trade tab
- [ ] Trade tab shows the real account balance from `/api/me`
- [ ] EURUSD row shows a real bid/ask that updates at least once a minute
- [ ] Tapping ASK opens the ticket; submitting places a real order in the prod DB
- [ ] The new position appears on the Positions tab within 5 seconds
- [ ] Close button on the position card actually closes it
- [ ] Logout button clears the session token from Keychain and lands on Login again

---

## Section E — What's deliberately out of scope this week

- KYC document upload (C.6.a)
- Deposit / Withdraw / Transfer flows (C.6.b–d)
- Push notifications (C.5)
- TradingView Pro chart (Phase 5 of `MOBILE-ROADMAP.md`)
- Arabic RTL (C.7.f)
- App Store submission (C.7.l)
- Development build for TestFlight (C.4)

These all matter, but none of them block the "real trader uses the app to trade" milestone. Pick them up in week 2+.

---

## Section F — Open questions for the team

Discuss in `#aeronex-mobile`:

1. **Token model.** Section B.1 — Session row vs JWT? Recommendation is Session row; need AJ + GS sign-off.
2. **Single account vs multi-account on mobile.** Web has multi-account; do we ship multi-account on mobile day 1 or v0.4?
3. **Demo accounts.** Should the mobile login screen offer a "Try with demo account" button for App Store reviewers? (App Store requires this for financial apps — they need a working demo account to review.)
4. **Branding hints.** Tenant.brandingHints isn't in the schema. Worth adding now (small migration) so per-tenant logo / accent override works, OR defer until we onboard a second broker?
5. **2FA enforcement.** Should we REQUIRE 2FA enrollment on mobile login for fintech compliance, OR let it stay optional? Web is optional today.
6. **Crash reporting.** Sentry on day 1 (free tier OK for now) or wait?
7. **Charts.** Stick with lightweight-charts for v0.x and only upgrade to TradingView Pro when needed for differentiation, OR start the TradingView license procurement now (4-8 week lead time)?

---

## Section G — How to use this checklist

This is a living document. As items ship, check the box and add the PR link. When all of Section C.1 + C.2 is checked, we cut a `v0.4` tag on the mobile repo and publish a release notes EAS Update.

Slack channel: `#aeronex-mobile`
Owners: Gaurav (mobile) · AJ + GS + AJJU (backend) · Gaurav (broker portal coordination)
