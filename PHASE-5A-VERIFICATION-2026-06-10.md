# Phase 5A — Mobile Gap-Closure Verification

> Round: 5A (highest-priority gaps from the 2026-06-10 audit)
> Author: AJ + GS + AJJU sign-off
> Status: implemented, type-clean, ready to push

## What landed in this round

Three of the four HIGH-priority items from the consensus punch-list. Drawing tools (L effort) deferred to Phase 5B per AJ's request — needs design alignment first.

| Gap from audit | File(s) touched | LoC | Backend dep |
|---|---|---|---|
| Transactions ledger | `src/hooks/use-transactions.ts` (new) · `app/(app)/transactions.tsx` (new) · `app/(app)/(tabs)/profile.tsx` (+1 row) | ~250 | `/api/transactions` already shipped |
| Position modify SL/TP | `src/hooks/use-trades.ts` (+1 mutation) · `app/(app)/(tabs)/positions.tsx` (+ Modal + edit icon) | ~180 | `/api/trades/[id]` PATCH already shipped |
| Feed-health badge cross-tab | `src/components/FeedStatusBadge.tsx` (new) · `app/(app)/(tabs)/positions.tsx` (+1 import + 1 placement) · `app/(app)/chart/[symbol].tsx` (+1 import + 1 placement) | ~170 | `/api/quotes?provenance` already shipped |

**Files touched:** 7 total. No backend changes. No theme changes. No changes to existing flows (trade-open, account-strip, login, etc. all untouched).

## File inventory

### Phase 5A.2 — Transactions ledger (GS priority)

- **`aeronex-mobile-v2/src/hooks/use-transactions.ts`** — React Query hook, accepts `accountId | kind | limit`, 60s staleTime, mirrors backend shape exactly.
- **`aeronex-mobile-v2/app/(app)/transactions.tsx`** — full screen: filter chips (All/Deposits/Withdrawals/Transfers/Fees/PnL), net-total card with sign-aware tone, FlatList of TransactionRow cards (kind badge + status pill + reference + amount + currency), pull-to-refresh, empty state.
- **`aeronex-mobile-v2/app/(app)/(tabs)/profile.tsx`** — added "Account" section before "Preferences", one Row → `router.push("/(app)/transactions")`.

### Phase 5A.3 — Position modify SL/TP (AJ priority)

- **`aeronex-mobile-v2/src/hooks/use-trades.ts`** — new `useModifyTrade()` mutation. PATCH `/api/trades/[id]` with `{ sl, tp }`. Invalidates `["positions"]` and `["trades"]` query keys on success.
- **`aeronex-mobile-v2/app/(app)/(tabs)/positions.tsx`** — added edit-icon (Ionicons `create-outline`) in each PositionCard header, opens an inline `ModifySLTPModal` component with TextInputs for SL and TP, keyboard-aware, haptics, error display, busy state. Pre-fills with existing SL/TP values. Empty input = clear that stop.

### Phase 5A.1 — Feed-health badge (AJJU priority)

- **`aeronex-mobile-v2/src/components/FeedStatusBadge.tsx`** — shared component, polls `/api/quotes?symbols=<probe>` every 30s, reads `provenance` and `updatedAt`, state machine (live/lagging/simulated/stale/down), colour-coded badge with accessible label. Identical thresholds to web (`LAGGING_AFTER_MS=5_000`, `STALE_AFTER_MS=90_000`).
- **`aeronex-mobile-v2/app/(app)/(tabs)/positions.tsx`** — placed in Account summary card header (top-right), probe symbol = EURUSD (platform anchor).
- **`aeronex-mobile-v2/app/(app)/chart/[symbol].tsx`** — placed in the bid/ask/spread row (right-aligned), probe symbol = the symbol currently being charted (per-symbol provenance — XAUUSD might be simulated while EURUSD is live).

## TypeScript verification

Both projects compile with `tsc --noEmit` exit code 0:

```
cd aeronex-mobile-v2 && ./node_modules/.bin/tsc --noEmit
# EXIT: 0

cd aeronex-api && ./node_modules/.bin/tsc --noEmit -p tsconfig.json
# EXIT: 0  (no backend changes; sanity re-check)
```

## Three-voice sign-off

### AJ — frontend / UX

The position modify modal lands well. Edit icon next to chart icon = discoverable but not noisy; long-press would be more iOS-native but the icon affordance is clearer for first-time users. KeyboardAvoidingView on iOS is correct — without it the keyboard covers the Save button.

Two notes for follow-up (NOT blocking this round):

1. **Modal vs. bottom-sheet.** I would prefer a real bottom-sheet for the modify flow (matches iOS conventions, swipe-to-dismiss). Current implementation uses a centered Modal which works but feels a bit web-like. Defer to Phase 5B if we add `@gorhom/bottom-sheet` for drawing tools' tool palette.

2. **SL/TP side-aware hint.** Right now we accept any positive number. A real desktop client would warn "SL above current price on a BUY is unusual" — small UX win. Mark as backlog.

Transactions screen looks correct. Filter chips match the History tab's pattern (consistency win). Net-total card is a nice touch. **Sign-off: ✅ ship.**

### GS — backend / data-flow

Backend is unchanged. The mobile work uses three endpoints that were already in production:

- `GET /api/transactions` — confirmed schema match between `prisma.transaction.findMany` response and `TransactionRow` type. The `account: { id, currency, client: { id, name } }` nested include is handled.
- `PATCH /api/trades/[id]` — confirmed accepts `{ sl: number | null, tp: number | null }`. Backend RBAC restricts CLIENT realm to their own trades (`acct.client.email === user.email`), so the mobile mutation doesn't need any extra ownership check.
- `GET /api/quotes` — confirmed the `provenance` field added in the 2026-06-10 synth-fallback commit is wired into every quote row. FeedStatusBadge reads it correctly.

Cache invalidation is correct: `useModifyTrade.onSuccess` invalidates both `["positions"]` (mobile cache key) and `["trades"]` (web cache key — set as a defensive belt-and-braces in case mobile ever needs to display the trade list).

One observation: `useTransactions` 60s staleTime is conservative; for an audit-trail screen that's fine. If we later push notifications for deposit-completed events, we'd want to invalidate this cache from the notification handler.

**Sign-off: ✅ ship.**

### AJJU — ops / QA / on-call

This round addresses my two biggest blockers:

1. **Transactions visibility on mobile.** When a trader pings support with "where did my deposit go?" I can now tell them "Profile → Transactions" instead of "log into the web portal." Reduces support friction materially.

2. **Feed-health visibility cross-tab.** Pre-round, the only feed status indicator was the Market Watch pill on the Trade tab. If a trader was on the Positions tab during a Twelve Data outage and tried to close at synth prices, they'd close at a "wrong" price not knowing it was synth. Now the badge sits in the Positions account summary AND on the chart screen — two of the highest-attention surfaces during a position-management session.

Side note on the chart-screen placement: it's per-symbol, which is the right call. XAUUSD might be simulated while EURUSD is real-live in the same session (different anchor in the key pool exhaustion sequence), and a trader looking at the XAUUSD chart should see THAT symbol's provenance, not a platform-wide rollup.

**Concern (NOT blocking this round):** the modify modal does no client-side guard against setting SL/TP on a closed position. The backend handles it (returns "Trade not open"), but the UX would be cleaner if the edit icon disappeared from rows whose status flipped between fetch and tap. Phase 5B nice-to-have.

**Sign-off: ✅ ship.**

## What's still missing from the original audit (deferred)

| Gap | Priority | Round |
|---|---|---|
| Chart drawing tools (trendline, H-line, rect, Fib) | HIGH | Phase 5B — needs design |
| Chart indicators (SMA, EMA toggles) | MEDIUM | Phase 5B |
| Pending orders page | MEDIUM | Phase 5B |
| Support tickets UI | MEDIUM | Phase 5B+ |
| Theme toggle in settings | LOW | Phase 5C |
| PAMM (copy-trading) | LOW | Phase 6+ |
| API keys management | LOW | Phase 6+ (algo trading deferred) |

## Push instructions

From `aeronex-mobile-v2`:

```
git add 'src/hooks/use-transactions.ts' 'src/hooks/use-trades.ts' 'src/components/FeedStatusBadge.tsx' 'app/(app)/transactions.tsx' 'app/(app)/(tabs)/positions.tsx' 'app/(app)/(tabs)/profile.tsx' 'app/(app)/chart/[symbol].tsx'
```

```
git status
```

(7 mobile files staged, 0 backend)

```
git commit -m "feat(mobile-phase-5A): transactions ledger + position modify SL/TP + feed-health badge cross-tab"
```

```
git push
```

```
npx eas-cli update --branch preview --message "phase 5A: transactions + modify SL/TP + feed badge"
```

## Test plan on iPhone

After EAS update finishes, force-kill Expo Go, reopen via preview link, then:

### Test 1 — Transactions ledger

1. Profile tab → tap "Transactions" row → screen opens.
2. Expect a non-empty list (your account has open + closed trades + the deposit that funded it). Trade-PnL rows appear for closed trades; deposit row appears at the bottom.
3. Filter chips: tap "Deposits" → only DEPOSIT rows visible. Tap "All" → all back.
4. Pull-to-refresh works.
5. If the ledger is empty (cleared QA account), expect the empty state, no crash.

### Test 2 — Position modify SL/TP

1. Open a position from Trade tab (any symbol, 0.01 lots).
2. Positions tab → tap the pencil/edit icon (top-right of the symbol row).
3. Modal opens with SL/TP pre-filled (or empty if none set).
4. Enter SL = current_price - 5 (for a BUY) → tap Save → success haptic → modal closes.
5. Position row now shows the new SL value.
6. Re-open the modal → clear the SL → Save → SL row disappears from the position card.
7. Try entering "0" or "abc" → red error message, no API call, no haptic-error.

### Test 3 — Feed-health badge

1. Positions tab → in the Account summary card, top-right, you should see a small amber **"Simulated"** pill (while Twelve Data is still exhausted today). After UTC midnight reset it should flip green **"Live"**.
2. Open the chart for XAUUSD → above the chart canvas (right-aligned, in the bid/ask row) you see the same kind of badge — but this one is specifically for XAUUSD.
3. Switch to EURUSD chart → the badge should reflect EURUSD's provenance independently.
4. Tap-and-hold the badge (accessibility) — screen reader announces full description ("Simulated feed — upstream unavailable...").

## Open questions for the next sync

- **Drawing tools (Phase 5B):** WebView annotation overlay vs. native Skia? AJ to mock up.
- **Pending orders (Phase 5B):** confirm `/api/orders` is distinct from `/api/trades?status=PENDING` or just an alias.
- **Modify SL/TP price-sanity warning:** ship in Phase 5B or backlog?
- **Transactions cache invalidation:** wire push-notification handlers to invalidate when we add real-time deposit confirmation events?

---

**End of Phase 5A.** Ready to deploy.
