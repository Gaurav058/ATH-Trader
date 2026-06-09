# AeroNex Trader (Mobile)

iOS + Android mobile client for the AeroNex trading platform. Single binary, multi-tenant. Built with React Native + Expo + TypeScript.

## What's in this repo today

A production-quality foundation, not a finished app. See `ARCHITECTURE.md` for stack choices, `MOBILE-ROADMAP.md` for the 12-week build plan.

**Already scaffolded:**
- Theme tokens (dark mode, AeroNex red/black brand, per-tenant override)
- API client adapted from `aeronex-client-terminal` (JWT Bearer instead of cookies)
- Session provider with Keychain storage + biometric unlock + 5-min background lock
- Quote streaming manager (SSE with exponential backoff, foreground/background aware)
- Expo Router navigation (auth stack → main tabs)
- Login screen with realm-aware email lookup
- 5 main tabs (Trade, Positions, History, Wallet, Profile)
- Chart screen with `lightweight-charts` (MVP, replaceable with TradingView Pro)
- Trade ticket modal with BUY/SELL/lot stepper/SL/TP
- Push notification lib stub with channel taxonomy

**Not yet built (see roadmap):**
- Backend changes (`/api/auth/login-mobile`, `/api/me/push-token`, etc.)
- KYC document upload screen
- Deposit / withdraw / transfer flows
- Settings screens beyond stubs
- Forgot-password + reset flows
- Notification preferences UI
- Price alerts CRUD
- Arabic RTL pass
- TradingView Pro chart upgrade

## Getting started

### Prerequisites

- Node.js 20+
- npm 10+ (or pnpm/yarn — pick one and stick to it)
- iOS: macOS + Xcode 15+, an iPhone for testing
- Android: Android Studio + Android SDK 34
- Expo account (free at expo.dev — used for EAS Build)

### First-time setup

```bash
cd aeronex-mobile
npm install
```

You'll need the JetBrains Mono fonts; download them and place into:
```
assets/fonts/JetBrainsMono-Regular.ttf
assets/fonts/JetBrainsMono-Bold.ttf
```
(from https://www.jetbrains.com/lp/mono/)

You'll also need placeholder app icons + splash. Quick stubs:
```
assets/icon.png            1024×1024
assets/splash.png          1242×2436
assets/adaptive-icon.png   1024×1024 (Android foreground)
assets/favicon.png         48×48
assets/notification-icon.png  96×96 monochrome white-on-transparent
```

### Running locally

```bash
# Start the dev server
npm run start

# In another terminal — choose one:
npm run ios          # iOS Simulator
npm run android      # Android Emulator
```

The Expo Go app on your phone can scan the QR — but iOS push notifications + biometric auth need a development build (`eas build --profile development`).

### Connecting to the backend

The app reads `EXPO_PUBLIC_API_URL` from `eas.json` profiles or `.env`:

```bash
# .env
EXPO_PUBLIC_API_URL=https://api.aeronexsoftsolutions.com
```

For local backend dev:
```bash
EXPO_PUBLIC_API_URL=http://192.168.1.42:4103  # your machine's LAN IP, not localhost
```

(localhost on the phone refers to the phone itself, not your dev machine — use LAN IP.)

### Building for TestFlight / Play Store

```bash
# One-time EAS setup
npx eas-cli login
npx eas-cli init                  # links to an EAS project
npx eas-cli credentials           # sets up signing

# Build for distribution
npm run build:ios:preview          # TestFlight-bound IPA
npm run build:android:preview      # APK for direct install

# Production build (signed for App Store / Play Store)
npm run build:ios:prod
npm run build:android:prod

# Submit (after store metadata setup — see MOBILE-STORE-SUBMISSION.md)
npm run submit:ios
npm run submit:android
```

## Project layout

```
aeronex-mobile/
├── app/                     # Expo Router routes (file-based)
│   ├── _layout.tsx          # Providers + root gate
│   ├── (auth)/              # Login, register, forgot, unlock
│   └── (app)/               # Authenticated routes
│       ├── (tabs)/          # Trade, Positions, History, Wallet, Profile
│       ├── chart/[symbol].tsx
│       └── ticket/[symbol].tsx
├── src/
│   ├── lib/                 # api-client, session, quotes, push
│   ├── theme/               # tokens + ThemeProvider
│   ├── components/          # shared UI primitives (to be built)
│   ├── state/               # zustand stores (to be built)
│   └── hooks/               # custom hooks (to be built)
├── assets/                  # icons, splash, fonts
├── ARCHITECTURE.md
├── MOBILE-ROADMAP.md
├── MOBILE-CHARTS-SPEC.md
├── MOBILE-PUSH-SPEC.md
├── MOBILE-STORE-SUBMISSION.md
├── README.md (this file)
├── package.json
├── tsconfig.json
├── app.json
└── eas.json
```

## Architecture cheat sheet

- **Theme:** All colors/spacing/sizes come from `@/theme/tokens.ts`. Use `useTheme()` inside any screen.
- **Auth:** `useSession()` exposes `state`, `loginWithPassword()`, `logout()`, biometric controls.
- **API:** `apiGet()`, `apiPost()`, etc. from `@/lib/api-client.ts` — automatically attach JWT.
- **Quotes:** `quoteStream.subscribe(symbol)` opens or extends the shared SSE connection. Quotes land in React Query cache.
- **Navigation:** Use `router.push()`, `router.back()`, `router.replace()` from `expo-router`. Paths match the file structure.
- **Push:** `registerForPushNotifications()` after login. Backend writes to `PushQueue` table; cron worker sends.

## Code conventions

- TypeScript strict mode, no `any` without a comment justifying
- React 18 hooks; no class components
- Each screen file owns its sub-components unless reused across screens
- Inline styles use theme tokens; no magic numbers or hex codes outside `tokens.ts`
- All user-facing strings go through `i18next` (Phase 4) — for now hardcoded English is fine but flag with `// TODO i18n`

## Tests

- Unit: `npm test` (Jest + jest-expo preset)
- Lint: `npm run lint`
- Type-check: `npm run typecheck`

Detox or Maestro for E2E added in Phase 5.

## Critical paths to start on Monday

The roadmap's Phase 1 backend work is the gating dependency. Have AJ/GS/AJJU start on:

1. `POST /api/auth/lookup-realm`
2. `POST /api/auth/login-mobile`
3. `POST /api/auth/refresh-mobile`
4. `POST /api/auth/logout-mobile`

The mobile team can run against mocked endpoints in the meantime, then swap when backend ships.

## Contact

This scaffold was generated by Claude on 2026-06-06 as part of the ATH-Trader engineering session that shipped Fixes 1-11 to the web client portal. Hand back to AJ/GS/AJJU for execution.

Questions? Read the specs first, then ask in `#aeronex-mobile` Slack channel.
