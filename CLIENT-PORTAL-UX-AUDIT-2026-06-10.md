# Client Portal — AccountStrip + Positions UX Audit

> Trigger: User screenshots of `app.rahmahbox.com/terminal` showing broken values in the highlighted Account Strip and the Positions table.
> Reviewer: senior fintech engineer, with cross-checks from AJ / GS / AJJU notes (handoff doc + project memory).
> Date: 2026-06-10.

## TL;DR

Every "live" number in the bottom Account Strip and the Positions table reads from **denormalized DB columns that no code path writes to** (`Account.equity`, `Account.freeMargin`, `Account.marginLevel`, `Trade.pnl` for OPEN trades). They show whatever the seed migration set them to — usually `balance` for `equity` and `0` for everything else. Combined with one rendering bug that cascades from `marginUsed`, this gives you:

- **MARGIN USED** stuck at `$892.65 / 100.0%` regardless of positions
- **FREE MARGIN** stuck at `$0.00` regardless of positions
- **EQUITY** stuck at `$892.65` (= balance) even when Open P&L is `+$86.90`
- **MARGIN LEVEL** stuck at `—` even with open positions
- **EXPOSURE** stuck at `100%` (cascade from broken MARGIN USED)
- **Positions row P&L** stuck at `+$0.00` while AccountStrip Open P&L shows `+$86.90` (two different sources, both partly wrong)
- **Positions row PRICE** column shows the open price, not the current market price
- **SWAP** stuck at `0.00` for OPEN positions

Same root cause as the leverage-gate bug I fixed earlier in `/api/trades` POST: **the backend should compute these live from `Trade` rows + canonical quotes, not read stale columns.**

---

## Test Methodology

1. **Screenshot diff** — compared "no positions" frame (06:19 UTC) vs "one XAUUSD BUY" frame (06:23 UTC).
2. **Code trace** — followed each numeric value from pixel → React component → fetch URL → API route → Prisma query.
3. **Data source verification** — confirmed whether the underlying DB column is actually written by any code path (`grep` for `.update`, `.upsert`, `.create` on each field).
4. **Cross-source consistency** — when the same logical value (Open P&L) appears in two UI places (AccountStrip and Positions row), compared the two routes to see why they disagree.

---

## Bug Inventory

### Bug #1 — `MARGIN USED` reads stale DB column → always equals balance

**Where the broken number comes from:**

`aeronex-api/src/app/api/trades/floating-pnl/route.ts:55-66`

```ts
if (accountId) {
  const acct = await prisma.account.findUnique({
    where: { id: accountId },
    select: { balance: true, equity: true, freeMargin: true, marginLevel: true },
  });
  if (acct) {
    balance     = Number(acct.balance);
    equity      = Number(acct.equity);       // ← stale
    freeMargin  = Number(acct.freeMargin);   // ← stale (always 0)
    marginLevel = acct.marginLevel != null ? Number(acct.marginLevel) : null;  // ← stale
    marginUsed  = equity - freeMargin;        // ← derived from stale columns
  }
}
```

`Account.freeMargin` is **never written** by any code path (verified by `grep -r "freeMargin" --include="*.ts" /aeronex-api/src` — only reads, no writes). At account-creation time it's whatever the seed sets (typically `0`). So `marginUsed = equity − 0 = equity = balance` for every account, regardless of open positions.

**What it should do** — same pattern as my fix in `/api/trades` POST leverage gate:

```
usedMargin = Σ((trade.volume × symbol.contractSize × trade.openPrice) / leverage)
            for every OPEN trade on the account
```

For your screenshot 2 (0.10 XAUUSD @ 2335.51, leverage 1:100, contractSize 100):
`usedMargin = (0.10 × 100 × 2335.51) / 100 = $23.36` — that's what should display, not $892.65.

---

### Bug #2 — `FREE MARGIN` reads same stale column → stuck at $0.00

**Where:** same route, line 63: `freeMargin = Number(acct.freeMargin)`.

`Account.freeMargin` is `0` in the DB → display shows `$0.00`.

**What it should do:**

```
freeMargin = equity − usedMargin
```

For screenshot 2: `freeMargin = $892.65 + $86.90 − $23.36 = $956.19`.

---

### Bug #3 — `EQUITY` reads stale DB column → equals balance even with floating P&L

**Where:** same route, line 62: `equity = Number(acct.equity)`.

`Account.equity` is initialized to `balance` and never re-computed. So even when AccountStrip shows `Open P&L: +$86.90` (computed live in the same response), `EQUITY` next to it stays at `$892.65` — the math doesn't add up to a human reader.

**What it should do:**

```
equity = balance + totalFloatingPnl
```

For screenshot 2: `equity = $892.65 + $86.90 = $979.55`.

---

### Bug #4 — `MARGIN LEVEL` reads stale DB column → always shows "—"

**Where:** same route, line 64: `marginLevel = acct.marginLevel != null ? Number(acct.marginLevel) : null`.

`Account.marginLevel` is `NULL` in every account row (never written). The route returns `null` → AccountStrip renders `—`.

**What it should do:**

```
marginLevel = (equity / usedMargin) × 100        when usedMargin > 0
marginLevel = null                                when no open positions
```

For screenshot 2: `marginLevel = ($979.55 / $23.36) × 100 = 4193%`. (Yes, that's correct for 0.10 lot on a $892 account at 1:100 leverage — very low risk.)

The AccountStrip already has the rendering logic for this:

```tsx
className={`v ${marginLevel && marginLevel > 200 ? "pos" : marginLevel && marginLevel < 100 ? "neg" : ""}`}
```

so when the number arrives, the colour coding (green > 200%, red < 100%) will work without any UI change.

---

### Bug #5 — `EXPOSURE` cascades from broken `MARGIN USED`

**Where:** `aeronex-client-terminal/src/components/workspace/account-strip.tsx:43-44`:

```tsx
const marginPct = balance > 0 ? (marginUsed / balance) * 100 : 0;
const exposure  = Math.min(100, Math.max(0, marginPct));
```

Since `marginUsed === balance` (bug #1), `marginPct = 100%` for every render, regardless of whether there are open positions. The horizontal meter therefore always shows fully-filled at 100%.

**Self-resolving** once Bug #1 is fixed — no UI change needed.

---

### Bug #6 — Positions row `P&L` reads stale `Trade.pnl` column → always shows `+$0.00`

**Where the data comes from:**

Web BottomTabs fetches `/api/trades?status=OPEN` (`bottom-tabs.tsx:47`). That route returns raw Prisma `Trade` rows (`aeronex-api/src/app/api/trades/route.ts:50-55`):

```ts
const trades = await prisma.trade.findMany({
  where, orderBy: { openedAt: "desc" }, take: 200,
  include: { account: { ... } },
});
// ...
return json(trades);
```

The `Trade.pnl` column is **only written at trade-close time** (see `/api/trades/[id]/close`). For OPEN trades it stays at `0` (its default).

Then `bottom-tabs.tsx:399, 530` renders:

```tsx
const pnl = t.pnl ?? (t.profit != null ? t.profit : 0);
```

→ always `0` for OPEN trades. Display: `+$0.00`.

**Why AccountStrip shows `+$86.90` but the row shows `+$0.00`** — they hit different endpoints:

| UI element | Endpoint | P&L source |
|---|---|---|
| AccountStrip "Open P&L" | `/api/trades/floating-pnl` | `floatingPnl()` lib computes live from `prisma.quote` (stale but non-zero, so accidentally produces a plausible number) |
| Positions table row "P&L" | `/api/trades?status=OPEN` | raw `Trade.pnl` column (zero for open trades) |

The two sources disagree visibly — that's the "P&L not showing" the user reported.

**What it should do:**

`/api/trades?status=OPEN` should enrich each row with `floatingPnl` computed against the live canonical adapter (Twelve Data + synth fallback), the same primitive used in `/api/trades` POST and `/api/trades/[id]/close`.

---

### Bug #7 — Positions row `PRICE` shows open price, not current market price

**Where:** there is no current-price enrichment in `/api/trades?status=OPEN`. The web row renders whatever Prisma returns for that trade. The Open and Price columns in screenshot 2 both show `2335.51000` because they're both reading `Trade.openPrice`.

In the parallel mobile-only `/api/positions/route.ts:72`:

```ts
currentPrice: Number(t.openPrice), // TODO: enrich with latest quote in v0.4
```

There's literally a `TODO` admitting the bug.

**What it should do:**

```
currentPrice = side === "BUY" ? quote.bid : quote.ask
            via canonical adapter (Twelve Data) → synth fallback
```

Same pricing path used by the trade-open route now. One helper function (`liveMarkFor(symbol, side, tenantId)`) shared by `/api/trades` POST, `/api/trades/[id]/close`, `/api/positions` GET, `/api/trades?status=OPEN`, and `/api/trades/floating-pnl` would centralize this and stop the bugs from recurring.

---

### Bug #8 — `SWAP` always shows `0.00` for OPEN positions

**Where:**

`/api/trades?status=OPEN` doesn't include swap at all — the enrichment loop at `aeronex-api/src/app/api/trades/route.ts:61-82` only fires when `status === "CLOSED"`:

```ts
if (status === "CLOSED" && trades.length > 0) {
  // ...query swapApplication, attach `swap` to each trade...
}
```

For OPEN trades the response row has no `swap` field at all → `bottom-tabs.tsx` falls back to the default `0.00`.

**What it should do:**

The same `SwapApplication` aggregation should run for OPEN trades too. The Web positions table is documented in your handoff doc to show ongoing swap accumulation (overnight financing). If the trade hasn't been held overnight yet, `swap = 0` is correct; if it has been held through ≥1 swap roll, the value should display.

---

### Bug #9 — `floatingPnl` lib reads `prisma.quote` (never written)

**Where:** `aeronex-api/src/lib/pricing.ts:80-105`:

```ts
const [quotes, symbolMasters] = await Promise.all([
  prisma.quote.findMany({ where: { symbol: { in: symbols } } }),
  prisma.symbolMaster.findMany({ where: { code: { in: symbols } } }),
]);
const qMap = new Map(quotes.map((q) => [q.symbol, q]));
// ...
for (const t of trades) {
  const q = qMap.get(t.symbol);
  if (!q) { out[t.id] = { pnl: 0, mark: null, marked: false }; continue; }
  const mark = t.side === "BUY" ? Number(q.bid) : Number(q.ask);
  // computePnl(...)
}
```

`prisma.quote` has zero writers anywhere in the codebase (same finding as the leverage-gate bug). When a row exists, it's stale seed data. When it doesn't, every trade gets `pnl = 0`.

The Account Strip's `+$86.90` in screenshot 2 is **accidentally plausible** because a stale seed row for XAUUSD happened to be priced near the trade's open price. On a different symbol with a more stale seed, you'd see a wildly wrong Open P&L instead of a small one. Either way, the number is not real.

**What it should do:** replace `prisma.quote.findMany` with `getCanonicalQuotes({ symbols, tenantId })` — same pattern as the open / close / quotes / ohlc / symbol routes I migrated over the last few hours. With synth fallback already on the canonical path, every consumer of pricing gets either a real Twelve Data tick or a deterministic synth tick — no more stale seed data.

---

## Surface-level Effects Table

| UI element | Should be | What user sees | Root cause |
|---|---|---|---|
| BALANCE | $892.65 | $892.65 | ✅ correct (only field reading from a column that IS updated) |
| EQUITY (screen 2) | $979.55 | $892.65 | Bug #3 — stale `Account.equity` column |
| OPEN P&L (screen 2) | -$13.04 to +$23 (depending on current XAUUSD mark) | +$86.90 | Bug #9 — `floatingPnl` uses stale seed `prisma.quote` row |
| MARGIN USED | $23.36 / 2.6% | $892.65 / 100.0% | Bug #1 — stale `freeMargin = 0` → derived `marginUsed = balance` |
| FREE MARGIN | $956.19 | $0.00 | Bug #2 — stale `Account.freeMargin` column |
| MARGIN LEVEL | 4193% (green) | — | Bug #4 — stale `Account.marginLevel` column |
| EXPOSURE bar | 2.6% sliver | 100% full | Bug #5 — cascades from Bug #1 |
| Positions row Open | 2335.51000 | 2335.51000 | ✅ correct |
| Positions row PRICE | live bid/ask | 2335.51000 | Bug #7 — no current-price enrichment |
| Positions row SWAP | 0.00 (until overnight roll) | 0.00 | Bug #8 — partly correct accidentally; will stay 0 even after overnight |
| Positions row P&L | live floating P&L | +$0.00 | Bug #6 — reads stale `Trade.pnl` column for OPEN trades |

---

## Why This Is The Same Bug Family As The Leverage Gate

Every bug in this list shares one root cause: **AeroNex was designed assuming that someone or some service would keep denormalized columns up to date** (`Account.equity`, `Account.freeMargin`, `Account.marginLevel`, `Trade.pnl` for OPEN trades, `prisma.quote`). That writer was never built. So every read returns whatever the seed migration wrote, which is `null` or `0` or `balance` depending on the column.

The leverage gate had the same shape: `/api/trades` POST checked `freeMargin > requiredMargin` against the same stale column → rejected every order. The fix was to **compute `freeMargin` live from `equity − Σ(open-trade margins)` instead of trusting the column**.

The same fix pattern works for AccountStrip + Positions. The math primitives are already there (`computePnl`, contract-size lookup, leverage parser). They just need to be plumbed into `/api/trades/floating-pnl`, `/api/trades?status=OPEN`, and `/api/positions`.

---

## Recommended Fix Plan (no code changes yet — for your approval)

**One shared helper, four route updates.** All backend, no frontend work required.

1. **New helper:** `aeronex-api/src/lib/live-pricing.ts`
   ```ts
   export async function liveMarkFor(symbol, side, tenantId): Promise<number | null>
   // canonical adapter → synth fallback, returns side-aware mark (close-buy = bid, close-sell = ask)
   ```

2. **`/api/trades/floating-pnl`:** stop reading `acct.equity/freeMargin/marginLevel`. Compute them inline:
   - `usedMargin = Σ(volume × contractSize × openPrice / leverage)` for the account's open trades
   - `equity = balance + totalFloatingPnl`
   - `freeMargin = equity − usedMargin`
   - `marginLevel = usedMargin > 0 ? (equity / usedMargin) × 100 : null`

3. **`floatingPnl()` in `pricing.ts`:** replace `prisma.quote.findMany` with a single `getCanonicalQuotes({ symbols, tenantId })` call. Drop the broken stale-seed path.

4. **`/api/trades?status=OPEN`:** mirror the CLOSED enrichment block — sum `SwapApplication` for open trades, compute floating P&L via the same canonical-adapter path, attach `currentPrice`, `swap`, and `pnl` to each row.

5. **`/api/positions` (mobile-only mirror):** delete the `TODO` and use the same enrichment helper.

6. **Frontend:** **zero changes**. AccountStrip already renders `marginLevel.toFixed(2)%` and the colour-coded thresholds the moment the backend starts returning the number. BottomTabs already renders `t.pnl` / `t.currentPrice` / `t.swap` the moment those fields appear in the response.

**Estimated effort:** one focused commit, ~150 lines of TS, type-clean check, push, verify. Same surgical pattern as the leverage-gate fix you confirmed working earlier today.

---

## Self-Verification Checklist (AJ / GS / AJJU style)

Before declaring this fixed, the test plan should cover:

- [ ] Open zero positions → AccountStrip shows BALANCE, EQUITY same as balance, OPEN P&L $0, MARGIN USED $0, FREE MARGIN = balance, MARGIN LEVEL —, EXPOSURE 0%
- [ ] Open one 0.01 EURUSD BUY → MARGIN USED ≈ $1.09, FREE MARGIN ≈ balance − $1.09, MARGIN LEVEL ≈ (equity / $1.09) × 100
- [ ] Open one 0.10 XAUUSD BUY → MARGIN USED ≈ $23.36, FREE MARGIN drops, MARGIN LEVEL drops correspondingly
- [ ] Verify Positions row PRICE column updates as bid/ask ticks (per 3 s)
- [ ] Verify Positions row P&L matches `(currentPrice − openPrice) × dir × volume × contractSize` to the cent
- [ ] Verify AccountStrip Open P&L EQUALS `Σ(positions row P&L)` exactly (single source of truth)
- [ ] Close the position → P&L gets written to `Trade.pnl`, position disappears from open list, history shows it
- [ ] Hold a position past 22:00 UTC (swap roll) → SWAP cell on the row populates with the financing amount

---

## Open Questions For The Team

1. Was there ever a worker / cron that was supposed to update `Account.equity` / `freeMargin` / `marginLevel`? CLAUDE.md doesn't mention one — confirm whether this was deferred infrastructure that never shipped, or whether someone wrote it and it bit-rotted.
2. The `Trade.pnl` column has dual meaning — final closed PnL for CLOSED trades, otherwise zero. Should we keep it as a closed-only field and compute open PnL purely live? Or should we update it for OPEN trades too (every N seconds via a cron)? Live-only is simpler and matches the rest of the codebase post-fix.
3. SWAP for OPEN positions — confirm with finance what timezone the roll-over runs at, and whether weekend rollover (triple-swap) is expected. Currently the `SwapApplication` enrichment path exists for CLOSED only; we need to mirror it for OPEN with the same calendar logic.
4. `Account.equity` denormalized column — keep it for snapshots/reporting, or drop it from the schema entirely? If kept, who writes to it?

---

End of audit. Ready to implement the fix plan above on your approval.
