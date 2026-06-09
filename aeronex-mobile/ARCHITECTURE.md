# AeroNex Mobile — Architecture Decision Record

**Date:** 2026-06-06
**Author:** Claude (foundation), AJ/GS/AJJU (implementation)
**Status:** Foundation laid; team executes the roadmap.
**Quality bar:** Match MT5, KuCoin, Vantage, Capital.com, TradingView mobile apps for performance + UX. Match `aeronex-client-terminal` web for theme + business logic.

---

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| **Framework** | React Native 0.74+ (Hermes engine) | Reuses your team's React/TypeScript skills from the web client portal. One codebase, two platforms. Hermes JIT delivers near-native cold-start on iOS/Android. Used by Discord, Bloomberg, Coinbase. |
| **Tooling** | Expo SDK 51 (managed workflow) | Solved problems: app icons, splash screens, push credentials, OTA updates (EAS Update), build pipeline (EAS Build), code signing. Bare-workflow eject path stays open if you need a custom native module. |
| **Language** | TypeScript strict mode | Matches `aeronex-client-terminal`. Type-share with backend via `aeronex-api/src/types` (publish as `@aeronex/types` internal package later). |
| **Routing** | Expo Router (file-based, on React Navigation v6) | Same mental model as Next.js App Router. Deep linking handled out of the box (critical for share-trade, reset-password, push-notification taps). |
| **State** | Zustand for global state + React Query (TanStack) for server state | Zustand: simpler than Redux for shell state (selected account, theme, etc.). React Query: caching/dedup/retry for quotes, accounts, KYC submissions. Identical pattern to TradingView mobile. |
| **HTTP** | `fetch` + custom client adapter (port of `aeronex-client-terminal/src/lib/api-client.ts`) | Same wire shape, same CSRF mechanics, same ApiError class. Drop-in compatibility with current backend. |
| **WebSockets / SSE** | `react-native-sse` library (proven) or native EventSource bridge | The web client uses SSE for quote streaming. Same protocol works on mobile via the library. Don't introduce WebSockets unless backend changes — keeps backend untouched. |
| **Charts** | TradingView Charting Library (Pro) embedded in a WebView, native event bridge for symbol/timeframe changes | This is how Capital.com and KuCoin do it. Native chart libraries (`react-native-charts-wrapper`, `victory-native`) cannot match TradingView for retail-trader UX expectations. Plan: license Pro Charting Library (~$$$/yr, see `MOBILE-CHARTS-SPEC.md`). MVP can ship with `lightweight-charts` (free, also by TradingView) until budget approves. |
| **Storage** | `expo-secure-store` for tokens, `AsyncStorage` for non-sensitive prefs | Matches Apple Keychain / Android Keystore semantics. Tokens never touch JS-accessible storage. |
| **Auth** | NextAuth-compatible session cookie + biometric unlock (`expo-local-authentication`) | Reuses your existing `aeronex-api/api/auth` endpoints. Cookie-based session works on mobile via `react-native-cookies`. Biometric unlock is a CLIENT-SIDE secondary gate (decrypts a stored refresh token) — server-side step-up unchanged. |
| **Push** | Expo Notifications API on top of APNs + FCM | One JS API, Expo handles native credentials. Backend posts to `https://exp.host/--/api/v2/push/send` with device tokens. Adds a new `DevicePushToken` Prisma model + `/api/me/push-token` endpoint. |
| **Forms** | React Hook Form + Zod | Same Zod schemas you use in `aeronex-api` for validation. Compile once, validate both server and client. |
| **Date/time** | `date-fns` + tz handling via `@formatjs/intl-locale` | Same as web. |
| **i18n** | `i18next` + `react-i18next` | Arabic RTL is a real production blocker for Dubai. RN handles RTL natively via `I18nManager.forceRTL(true)` once Arabic is selected. |
| **Crash + analytics** | Sentry React Native + Sentry Performance | Already on web; same DSN namespace. |
| **CI/build** | EAS Build (Expo's managed CI) | Native builds run in Expo's cloud, no Mac required for iOS. EAS Submit handles App Store + Play Store uploads. |

## 2. App identity & multi-tenancy

**Single binary, multi-tenant by login.** Same model as `aeronex-client-terminal`.

- App bundle ID: `com.aeronextech.client`
- Display name: "AeroNex Trader"
- Login flow:
  1. User enters email → app calls `POST /api/auth/lookup-realm` (new endpoint, returns `{realm: "CLIENT", tenantId, brandingHints}`)
  2. App applies tenant branding (logo, primary color, app theme variant)
  3. User completes login with password (+ optional TOTP step-up)
  4. Session cookie stored in Keychain
  5. Subsequent app launches: silent re-auth via stored refresh token + biometric prompt

Tenant branding cascades the same way as the web. Each tenant's `Tenant.brandingHints` JSON (logo URL, primary color, support email) is fetched on login and cached.

**Why not white-label per tenant:** App Store review for every new broker is 2-4 weeks. Single binary lets a new broker onboard in hours, not weeks. Bloomberg, MT5, TradingView all do this.

## 3. Project structure

```
aeronex-mobile/
├── app.json                     # Expo config (icons, splash, scheme, plugins)
├── eas.json                     # EAS Build profiles (dev, preview, production)
├── package.json
├── tsconfig.json
├── babel.config.js
├── README.md
├── ARCHITECTURE.md              # this file
├── MOBILE-ROADMAP.md            # 12-week phased plan
├── MOBILE-CHARTS-SPEC.md        # TradingView integration plan
├── MOBILE-PUSH-SPEC.md          # APNs/FCM + backend changes
├── MOBILE-STORE-SUBMISSION.md   # App Store + Play Store checklist
├── assets/
│   ├── icon.png                 # 1024x1024 app icon
│   ├── splash.png               # 1242x2436 splash screen
│   ├── adaptive-icon.png        # Android adaptive icon foreground
│   ├── favicon.png
│   └── fonts/
│       └── JetBrainsMono-*.ttf  # Tabular numerals for prices
├── app/                         # Expo Router (file-based routes)
│   ├── _layout.tsx              # Root layout — providers
│   ├── (auth)/
│   │   ├── _layout.tsx          # Auth stack
│   │   ├── login.tsx
│   │   ├── forgot-password.tsx
│   │   ├── reset-password/[token].tsx
│   │   └── register.tsx
│   ├── (app)/
│   │   ├── _layout.tsx          # Main tabs
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx
│   │   │   ├── trade.tsx        # Market watch + chart split
│   │   │   ├── positions.tsx
│   │   │   ├── history.tsx
│   │   │   ├── wallet.tsx
│   │   │   └── profile.tsx
│   │   ├── chart/[symbol].tsx   # Fullscreen chart
│   │   ├── ticket/[symbol].tsx  # Trade ticket modal
│   │   ├── orders/[id].tsx
│   │   ├── settings/
│   │   │   ├── kyc.tsx
│   │   │   ├── security.tsx
│   │   │   ├── preferences.tsx
│   │   │   └── notifications.tsx
│   │   └── support/index.tsx
│   └── modal.tsx                # Reusable modal
├── src/
│   ├── lib/
│   │   ├── api-client.ts        # Port of web client api-client
│   │   ├── api-types.ts         # Shared with backend
│   │   ├── session.ts           # Session store + biometric unlock
│   │   ├── quotes.ts            # SSE quote stream manager
│   │   ├── push.ts              # Push notification registration
│   │   ├── secure-store.ts      # Keychain wrapper
│   │   └── format.ts            # Price/lot formatters
│   ├── theme/
│   │   ├── tokens.ts            # Colors, spacing, typography (matches web)
│   │   ├── ThemeProvider.tsx
│   │   └── useTheme.ts
│   ├── components/
│   │   ├── primitives/          # Button, Input, Card, Badge (theme-aware)
│   │   ├── chart/
│   │   │   ├── TradingViewChart.tsx     # WebView wrapper
│   │   │   └── LightweightChart.tsx     # MVP fallback
│   │   ├── market/
│   │   │   ├── SymbolRow.tsx
│   │   │   ├── QuoteCell.tsx
│   │   │   └── MarketWatchList.tsx
│   │   ├── trade/
│   │   │   ├── TradeTicket.tsx
│   │   │   ├── BuySellButtons.tsx
│   │   │   ├── VolumeStepper.tsx
│   │   │   └── BracketControls.tsx
│   │   ├── positions/
│   │   │   ├── PositionRow.tsx
│   │   │   └── PositionList.tsx
│   │   └── shell/
│   │       ├── TopBar.tsx
│   │       ├── FeedStatusPill.tsx       # Port from web
│   │       └── AccountSwitcher.tsx
│   ├── state/
│   │   ├── useSession.ts        # Zustand store
│   │   ├── useShell.ts          # selected account, active symbol, theme
│   │   └── useFeatures.ts       # feature flag map
│   └── hooks/
│       ├── useQuote.ts          # subscribe to symbol quote
│       ├── usePositions.ts
│       ├── useAccounts.ts
│       └── useTrades.ts
├── plugins/
│   └── with-biometrics.ts       # Expo config plugin for biometric Info.plist
└── __tests__/
    ├── api-client.test.ts
    └── format.test.ts
```

## 4. Reference apps — what we steal from each

| App | What we copy | Implementation note |
|---|---|---|
| **MT5** | Order ticket with explicit lot stepper (0.01 increments), one-tap close from positions row, color-coded P&L | Trade ticket bottom-sheet modal, not full-screen. Haptic feedback on order submit. |
| **TradingView** | Chart UX — pinch-zoom, drag-to-pan, fullscreen mode, timeframe pills, drawing tools | Use TradingView Charting Library Pro in WebView. Drawing tools come free with the library. |
| **KuCoin** | Live ticker tape at the top, account switcher in toolbar, dark-mode-first design | Top bar always shows watch-list ticker (4-5 symbols) with auto-scroll. |
| **Vantage** | Account stats card on home screen (Balance, Equity, Free Margin, Margin Level) | First-screen `MetricsBar` — same data the web shows but in a card grid. |
| **Capital.com** | Push notification design (price-target hit, order filled, margin warning, deposit confirmed) | `MOBILE-PUSH-SPEC.md` enumerates every notification type with copy. |

## 5. Performance targets (MT5-grade)

| Metric | Target | How we hit it |
|---|---|---|
| Cold start to first meaningful paint | < 1.5s on 2020 mid-range Android | Hermes engine, code-split routes, lazy-load chart WebView, splash screen with logo |
| Quote update latency (server → display) | < 200ms p95 | SSE stream, batch render via `useDeferredValue`, use FlatList `getItemLayout` |
| Trade ticket submission round-trip | < 500ms median | Optimistic UI: button flashes "Sending" → "Filled" with haptic; reconcile with server response |
| Chart interaction at 60fps | 60fps under pinch-zoom on 1-year of 1m candles | TradingView Pro is already optimized for this. WebView GPU acceleration enabled. |
| Memory footprint with 10 open charts | < 250MB | Charts get unmounted when off-screen; only the active chart's WebView stays warm. |
| Crash-free sessions | > 99.5% | Sentry monitors. Strict TypeScript catches most runtime errors at compile time. |

## 6. Backend changes required

Minimal — the existing `aeronex-api` already exposes everything the web client uses. New work:

1. **`POST /api/auth/lookup-realm`** — input email, output `{realm, tenantId, brandingHints, requires2FA}`. Lets the app pre-flight branding before login.
2. **`POST /api/me/push-token`** — register Expo push token. Body `{token, platform, deviceModel}`. Stored on new `DevicePushToken` Prisma model.
3. **`DELETE /api/me/push-token/:id`** — unregister on logout.
4. **`POST /api/me/biometric-consent`** — opt-in flag stored on User. Audit logged.
5. **New Prisma model `PushNotification`** — for tracking deliveries (server-side outbox pattern).
6. **Webhook from order/deposit/margin systems** → existing notification dispatcher → push to all registered tokens for the user.

All of these are additive. Zero web changes.

## 7. Phased rollout

See `MOBILE-ROADMAP.md` for the 12-week plan. Summary:

- **Weeks 1–2:** Foundation. This scaffold + auth + tabs + theme + first 5 screens skeleton.
- **Weeks 3–4:** Market watch + chart (`lightweight-charts` MVP) + trade ticket.
- **Weeks 5–6:** Positions, history, wallet, profile, KYC upload (reuse web logic).
- **Weeks 7–8:** Push notifications, deep linking, biometric unlock, Arabic RTL.
- **Weeks 9–10:** TradingView Pro upgrade, performance pass, accessibility audit.
- **Week 11:** TestFlight + Play Store internal track beta.
- **Week 12:** App Store + Play Store production submission. ~2-4 weeks of review on top.

## 8. Cost estimates

| Item | Annual cost |
|---|---|
| Apple Developer Program | $99 |
| Google Play Developer | $25 one-time |
| TradingView Charting Library Pro | $1,500–6,000 (revenue-dependent) |
| EAS Build (Pro plan) | $99/mo = $1,188 |
| Sentry React Native (Team plan) | $312 |
| Expo Push Notifications | Free up to 100k devices, then $99/mo |
| **Total v1 year-one** | **~$3,000–8,000** |

## 9. Non-goals for v1

- Copy trading / social features
- MAM/PAMM management UI (defer — these are broker-side ops)
- Advanced drawing tools beyond what TradingView ships
- Custom indicators / strategy backtesting (Pine Script not on mobile)
- Bank wire deposit flows (use existing web flow via in-app browser)
- Tablet-optimized layouts (build for phones first, iPad/Android-tablet in v2)

---

This document is the contract between today's scaffold and what AJ/GS/AJJU build over the next 12 weeks. Every architectural decision is justified above. If anyone wants to deviate, they propose an ADR amendment.
