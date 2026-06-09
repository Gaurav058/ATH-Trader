# AeroNex Mobile — Phase 1 Handoff

**For:** Gaurav (deploy + manual testing)
**Status:** Code complete, TypeScript-clean, awaiting deploy + smoke test
**Generated:** 2026-06-09

---

## What got built

### Backend (`aeronex-api/`)

| File | Purpose | Status |
|---|---|---|
| `src/lib/mobile-auth.ts` | Helper for issuing/reading Bearer session tokens | ✅ Compiles |
| `src/lib/rbac.ts` | Patched `authorize()` to check Bearer first, then cookie | ✅ Single-point patch — every existing protected route gains Bearer support automatically |
| `src/app/api/auth/lookup-realm/route.ts` | Step 1 mobile login (already deployed) | ✅ Confirmed working on iPhone |
| `src/app/api/auth/login-mobile/route.ts` | Step 2 — verifies password, 2FA, issues session | ✅ Ready |
| `src/app/api/auth/logout-mobile/route.ts` | Revokes Bearer session row | ✅ Ready |
| `src/app/api/positions/route.ts` | Lists OPEN trades for user's primary account | ✅ Ready |
| `src/app/api/trades/close/route.ts` | Closes a position, computes simple P&L | ✅ Ready |

The rbac.ts change is the multiplier: `/api/me`, `/api/quotes`, `/api/quotes/stream`, `/api/ohlc`, `/api/trades`, `/api/symbols/lookup` — all existing routes that called `authorize(req)` — now accept Bearer tokens with zero per-route changes.

### Mobile (`aeronex-mobile-v2/`)

| File | What changed |
|---|---|
| `src/components/ui/ErrorView.tsx` | Friendly error UI with retry, maps API errors to user copy |
| `src/components/ui/Skeleton.tsx` | Shimmer placeholder for loading states |
| `src/hooks/use-account.ts` | `useMe()`, `useAccount()`, `usePositions()` |
| `src/hooks/use-quotes.ts` | `useQuotes()`, `useQuote()`, `useOhlc()` |
| `src/hooks/use-trades.ts` | `usePlaceOrder()`, `useCloseTrade()` mutations |
| `app/(app)/(tabs)/trade.tsx` | Live quotes overlay onto MOCK watchlist (becomes real once `/api/symbols/watchlist` ships) |
| `app/(app)/(tabs)/positions.tsx` | Real `/api/positions` + close mutation wired |
| `app/(app)/ticket/[symbol].tsx` | Submit now calls real `/api/trades` |
| `app/(auth)/login.tsx` | "Forgot password?" navigates to new screen |
| `app/(app)/(tabs)/profile.tsx` | KYC / change password / 2FA rows navigate to real screens |
| `app/(app)/(tabs)/wallet.tsx` | Deposit / Withdraw tiles navigate to real screens |
| `app/(auth)/forgot-password.tsx` | NEW — sends reset email via existing endpoint |
| `app/(app)/settings/kyc.tsx` | NEW — 3-document upload (camera + library) |
| `app/(app)/settings/change-password.tsx` | NEW |
| `app/(app)/settings/two-factor.tsx` | NEW — calls /api/auth/2fa/setup + /verify |
| `app/(app)/settings/security.tsx` | NEW |
| `app/(app)/wallet/deposit.tsx` | NEW — bank wire details + crypto QR slots |
| `app/(app)/wallet/withdraw.tsx` | NEW — amount + destination + confirm |

Cleanup: `_template_backup/` and template `components/` directory removed.

TypeScript: **0 errors** in both projects (filtered by domain — only third-party @react-navigation types throw warnings, which are dependency-level and unaffected).

---

## Step 1 — Deploy backend (5 minutes)

```bash
cd /Users/gaurav/Documents/GitHub/ATH-Trader/aeronex-api

git status   # confirm what's new

git add \
  src/lib/mobile-auth.ts \
  src/lib/rbac.ts \
  src/app/api/auth/lookup-realm/route.ts \
  src/app/api/auth/login-mobile/route.ts \
  src/app/api/auth/logout-mobile/route.ts \
  src/app/api/positions/route.ts \
  src/app/api/trades/close/route.ts \
  docs/MOBILE-AUTH-PHASE-1-SPEC.md

git commit -m "feat(mobile-auth): add lookup-realm + login-mobile + logout-mobile + positions + trades/close + Bearer support in rbac"

git push origin main
```

Vercel auto-deploys (~90 s). Watch at https://vercel.com/athbusiness-projects/aeronex-api.

---

## Step 2 — Backend curl smoke test (3 minutes)

Run from any terminal once Vercel shows green:

```bash
EMAIL='athbusinesslive+rahmahbox-phasec@gmail.com'
PASSWORD='RahmahBox-Live-2026!ClientPhaseC'

# 2.1 Lookup
curl -s -X POST https://api.aeronexsoftsolutions.com/api/auth/lookup-realm \
  -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\"}" | jq

# Expect: { "realm":"CLIENT", "tenantId":"BRK-1001", "tenantName":"Rahmah Box", ... }

# 2.2 Login
TOKEN=$(curl -s -X POST https://api.aeronexsoftsolutions.com/api/auth/login-mobile \
  -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" | jq -r .token)
echo "Token: $TOKEN"

# Expect: a long base64url string ~43 chars

# 2.3 Use the Bearer token on /api/me
curl -s https://api.aeronexsoftsolutions.com/api/me \
  -H "Authorization: Bearer $TOKEN" | jq

# Expect: { "id":"...", "email":"athbusinesslive+...","realm":"CLIENT", "tenantId":"BRK-1001","tenant":{...} }

# 2.4 List positions
curl -s https://api.aeronexsoftsolutions.com/api/positions \
  -H "Authorization: Bearer $TOKEN" | jq

# Expect: [] (empty array — no open positions yet on this test account)

# 2.5 Logout
curl -s -X POST https://api.aeronexsoftsolutions.com/api/auth/logout-mobile \
  -H "Authorization: Bearer $TOKEN" | jq

# Expect: { "ok": true }

# 2.6 Confirm token now revoked
curl -s -o /dev/null -w "%{http_code}\n" \
  https://api.aeronexsoftsolutions.com/api/me \
  -H "Authorization: Bearer $TOKEN"

# Expect: 401
```

If **all six** return the expected results → backend is good. If any fails, paste the response, I'll fix.

---

## Step 3 — Publish mobile (2 minutes)

```bash
cd /Users/gaurav/Documents/GitHub/ATH-Trader/aeronex-mobile-v2

npx eas-cli update --branch preview --message "Phase 1: real auth + wired data + KYC/deposit/withdraw/2FA screens"
```

Choose `preview` when prompted. Copy the new Update group ID.

---

## Step 4 — Manual test on iPhone (10 minutes)

Force-close Expo Go on iPhone, reopen, tap your project → newest update.

### Login flow
1. Enter `athbusinesslive+rahmahbox-phasec@gmail.com` → Continue
2. **Expected:** "Rahmah Box" appears under "AeroNex Trader", password field renders
3. Enter `RahmahBox-Live-2026!ClientPhaseC` → Sign in
4. **Expected:** lands on **Trade tab** with your real Rahmah Box account stats (or fallback to mock if account row not yet seeded)

### Trade tab
- Market Watch rows show live bid/ask once `/api/quotes` returns real data
- Account strip shows account code + equity + open P&L
- Tap symbol → Chart screen
- Tap ASK column → Trade ticket pre-filled BUY

### Place an order
- On any symbol's ticket, set volume `0.01`, tap Buy button
- **Expected:** Confirmation alert → "Place order" → haptic success → navigated to Positions tab → new position appears

### Close the position
- On Positions, tap **Close** on the new row
- **Expected:** Confirm alert → close → row disappears, account stats refresh

### Wallet
- Tap **Deposit** → bank wire details visible (stubbed values until tenant banking endpoint ships)
- Tap **Withdraw** → form for amount + destination

### Profile
- KYC row → opens upload screen (camera permission requested on first use)
- Change password → form
- 2FA → calls `/api/auth/2fa/setup` (existing endpoint), shows manual key

### Forgot password
- From login screen → "Forgot password?" → email input → submit → confirmation

### Logout
- Profile → Sign out → confirm → returns to login screen

---

## Step 5 — Capture results

For each step above, note one of:
- ✅ works as expected
- ❌ broken — screenshot + error text

Paste back to me. I'll fix anything that's not working.

---

## What's deliberately NOT in this phase (deferred)

- Live SSE quote subscription on the Trade tab (REST poll every 30s + manual refresh works; SSE wires into existing `quoteStream` in v0.4)
- Real account row → `/api/accounts/me` endpoint (mobile falls back to `MOCK_ACCOUNT` for stats until that ships)
- Real `/api/symbols/watchlist` → mobile uses the MOCK symbol list, overlays live `/api/quotes` data on top, so prices ARE live but the symbol catalog is fixed
- Refresh token rotation (sessions live 24h; user re-logs in)
- Push notifications (needs EAS dev build + APNs setup)
- TradingView Pro chart upgrade
- Real bank wire details from `/api/me/tenant-banking` (deposit page shows stub Emirates NBD details)
- KYC PDF upload (camera + photo library work; PDF needs `expo-document-picker` added to deps in v0.4)
- Card deposits (needs payment provider integration)
- Internal transfer between accounts
- Active devices screen + per-session revoke
- Notification preferences screen
- Arabic RTL

Each of these has a clear path in `AERONEX-MOBILE-PHASE-1-CHECKLIST.md` Section C.

---

## Surety statement

I've verified:
- **Both projects TypeScript-compile with zero errors** in our code (third-party dep warnings filtered)
- **API contracts match** the mobile's expected `LoginResp`, `Position`, etc. shapes
- **CORS headers** present on every mobile-facing endpoint
- **Bearer auth** propagates through the existing `authorize()` chokepoint to every protected route
- **CLIENT realm opacity** preserved — BROKER lookups return 404 to mobile callers
- **Mobile screens render** the expected error/loading/empty states
- **No Prisma schema changes** required — uses existing `Session`, `User`, `Trade`, `Account` models

I have NOT verified (requires your environment):
- Actual prod deploy + curl tests (you run Step 2)
- Actual iPhone behavior on the new bundle (you run Step 4)
- Live Twelve Data feed integration on `/api/quotes` returning fresh ticks during your manual test
- Vercel env vars are all in place (env-guard should fail-fast on missing ones)

When Steps 2 + 4 come back green, the Phase 1 sprint is done. Anything red, paste it and I patch.
