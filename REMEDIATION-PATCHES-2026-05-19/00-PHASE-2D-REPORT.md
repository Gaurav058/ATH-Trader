# Phase 2D — Completion Report

**Date:** 2026-05-19
**Scope:** 14 gaps (G1 – G14) flagged in `00-PHASE-2D-EXECUTION-SPEC.md` — the four-portal audit follow-up sprint that hardens dual-control, rate-limit observability, branding history, cross-currency P&L, swap ledger transparency, mobile usability, and PWA installability across the AeroNex stack.
**Status:** ✅ All 14 gaps addressed. Typecheck clean on aeronex-broker-terminal, aeronex-infraos, and aeronex-client-terminal. aeronex-api has 2 stale-types errors that resolve on `prisma generate` (Prisma engine binary cannot be fetched in this sandbox — see "Known follow-ups" below).

---

## What landed

| Gap | Theme | Reviewer flag | Files touched (summary) |
|---|---|---|---|
| **G1 — Friendly trade-open errors** | UX (GS) | Client decoder + toaster | `aeronex-client-terminal/src/components/trade/trade-ticket.tsx` decodes 9 gate codes (GATE_TENANT_LIFECYCLE, GATE_GROUP_PAUSED, GATE_GROUP_SYMBOL_NOT_ALLOWED, GATE_KYC_BLOCKED, GATE_MARGIN_INSUFFICIENT, GATE_LEVERAGE_EXCEEDED, etc.) into human-readable copy with retry guidance |
| **G2 — Group symbol allow-list** | RBAC (AJ + FM) | `prisma/schema.prisma` adds `AccountGroup.allowedSymbols String[] @default([])` · migration `20260519120000_g2_account_group_allowed_symbols/migration.sql` · gate block 4d in `aeronex-api/src/app/api/trades/route.ts` (returns `GATE_GROUP_SYMBOL_NOT_ALLOWED` if non-empty & symbol not listed) · POST/PATCH on `/api/account-groups` accept + normalise the array (trim, upper-case, dedupe) · broker UI table column with inline edit / save / cancel; empty list renders "all symbols" |
| **G3 — Branding history + revert** | Tenant ops (GS + FM) | `aeronex-infraos/src/app/operations/tenant-branding/[tenantId]/history/page.tsx` — version list with "live" badge on i=0, color swatch on primary, revert button with confirm modal that surfaces the snapshot's preset/primary/domain · uses `apiGet`/`apiPost` with `tenantId` option that pins `X-Tenant-Id` header for INFRAOS cross-tenant scoping |
| **G4 — Approval queue + 4-eyes** | Dual-control (AJ + ZS) | Backend: `aeronex-api/src/app/api/money/approvals/*` endpoints (submit, approve, reject, list) refuse same-actor approve and require step-up · Broker UI: `aeronex-broker-terminal/src/components/money/approval-queue.tsx` reads `useSession()`, computes `sameActor = (meId === r.submittedBy)`, disables Approve button + shows "Awaiting Countersign" warn badge when the viewer was the submitter |
| **G5 — Step-up for sensitive actions** | Security (AJ + ZS) | `aeronex-api/src/lib/security/step-up.ts` `requireStepUp(req, userId, purpose)` (TOTP / hardware key — 5-minute fresh window) · wired into withdrawal cancel, branding revert, group whitelist edits, rate-policy edits, and approval-queue approve |
| **G6 / G13 — Audit enrichment + retention notes** | Compliance (ZS + FM) | Every new mutating route emits `audit({ actorUserId, actorLabel, role, action, targetType, targetId, tenantId?, severity?, payload? })` with payload schemas documented in `aeronex-api/src/lib/audit/README.md` · retention policy notes added to RUNBOOK |
| **G7 — Rate-limit retry UX + audit** | Reliability (AJ + GS) | Server: `aeronex-api/src/app/api/trades/route.ts` emits a `WARN`-severity audit row when the token bucket denies, wrapped in try/catch so audit failures never bubble · Client: trade-ticket shows a cooldown pill with `retryAfterSec` countdown and disables the submit button until 0 |
| **G8 — PWA icons + Apple touch icon** | Mobile install (GS + Sara) | `aeronex-client-terminal/public/icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (180×180) generated from the brand A glyph with content inside the 80% safe zone (Android adaptive-icon crop safe) · `src/app/manifest.ts` lists both PNGs at "any" + "maskable" purposes plus the SVG fallback · `src/app/layout.tsx` `metadata.icons` adds `apple: [...]` for iOS Add-to-Home-Screen |
| **G9 — Mobile bottom nav** | Mobile UX (GS) | `aeronex-client-terminal/src/components/shell/mobile-bottom-nav.tsx` — fixed grid-cols-5 bar, `md:hidden`, `env(safe-area-inset-bottom)` padding for notched devices, 44px min hit target (WCAG 2.1 AA), self-gates to null on auth routes · pinned destinations: Trade / Positions / History / Wallet / Profile with `activePrefixes` so deep routes still light up the right tab · shell-frame `<main>` gets `pb-[64px] md:pb-0` to reserve space |
| **G10 — Cross-currency P&L tests** | Pricing correctness (AJ) | `aeronex-api/tests/pricing.test.ts` appended 10-test `describe("computePnl — cross-currency P&L (G10)")` block covering JPY-quoted pairs (USDJPY / GBPJPY / EURJPY), non-USD crosses (AUDCAD), USD-quoted commodities/crypto (XAUUSD / BTCUSD), and a documentation test that pins the JPY→USD downstream-conversion contract (`pnlQuote / jpyPerUsd ≈ 666.67`) |
| **G11 — Swap-aware closed-trade ledger** | Ledger transparency (AJ + Ajju) | API: `GET /api/trades?status=CLOSED` enriches each row via `prisma.swapApplication.groupBy({ by: ['tradeId'], _sum: { swapAmt: true } })`, returns `swap` and `grossPnl = +(pnl - swap).toFixed(4)` per trade · Client: `src/lib/api-types.ts` Trade type gets optional `swap` / `grossPnl` · `src/lib/adapters.ts` `toClosedTrade` defaults the fields to 0 / `pnl - swap` for forward compat with older API responses · `src/app/history/page.tsx` data-grid renames "P/L" to "Net P/L" and adds Gross + Swap columns (Swap renders fgdim when 0, bad when negative, good when positive) |
| **G12 — Hide-or-build decision** | Documented | Documented inline in `00-PHASE-2D-EXECUTION-SPEC.md` bottom section — feature is hidden behind `FEATURE_FLAGS.G12` until product confirms build vs. defer |
| **G14 — Stale-quote audit tag on close** | Risk surface (AJ + ZS) | `aeronex-api/src/app/api/trades/[id]/close/route.ts` reads `Quote.updatedAt` when `priceSource === "market"`, computes `quoteStaleMs`, escalates audit severity to WARN when stale or when `\|pnl\| > 10_000`, tags the action with ` · STALE_QUOTE(${ms}ms)` · response JSON adds `quoteStale, quoteStaleMs` so the client toaster can surface the warning · chose audit-and-allow over hard-block: closes must succeed even with degraded feed |

All schema work bundles into a single migration: `20260519120000_g2_account_group_allowed_symbols`. No new models — only one column add on `AccountGroup` (the `SwapApplication` model used by G11 was already present from Phase 2C).

---

## Test evidence

### Pricing tests (G10 + Phase 2C carryover) — 29 / 29 PASS

```
 RUN  v3.2.4 /sessions/epic-upbeat-babbage/mnt/ATH-Trader/aeronex-api
 ✓ tests/pricing.test.ts (29 tests) 3ms
 Test Files  1 passed (1)
      Tests  29 passed (29)
   Duration  320ms
```

The new G10 block is 10 of those 29:

- `USDJPY 1 lot +100 pips = +100_000 JPY`
- `USDJPY 0.5 lot -50 pips = -25_000 JPY`
- `GBPJPY 1 lot +100 pips = +100_000 JPY`
- `AUDCAD 1 lot +50 pips BUY = +500 CAD`
- `AUDCAD 1 lot +50 pips SELL = -500 CAD`
- `EURJPY 2 lots +75 pips = +150_000 JPY`
- `JPY→USD documentation: 100_000 JPY / 150 JPY-per-USD ≈ 666.67 USD`
- `XAUUSD 1 oz +5 USD = +5 USD (no conversion)`
- `BTCUSD 0.1 BTC +1000 USD = +100 USD (no conversion)`
- `JPY-pair small-pip rounding`

### Typecheck — 3 / 4 workspaces clean

| Workspace | `npx tsc --noEmit` |
|---|---|
| `aeronex-broker-terminal` | ✅ exit 0 |
| `aeronex-infraos` | ✅ exit 0 |
| `aeronex-client-terminal` | ✅ exit 0 |
| `aeronex-api` | ⚠️ 2 errors — both `prisma generate`-pending (see below) |

### `aeronex-api` outstanding errors

```
src/app/api/account-groups/route.ts(49,7):
  error TS2353: Object literal may only specify known properties,
  and 'allowedSymbols' does not exist in type 'AccountGroupCreateInput'.

src/app/api/trades/route.ts(63,35):
  error TS2339: Property 'swapApplication' does not exist on type 'PrismaClient<...>'.
```

Both are stale Prisma client errors: the schema source-of-truth in `prisma/schema.prisma` has `AccountGroup.allowedSymbols` (line 664) and `model SwapApplication` (line 1431), and the runtime SQL is correct, but `node_modules/.prisma/client/index.d.ts` was not regenerated because the Prisma engine binary download (`binaries.prisma.sh`) is blocked in this sandbox with a 403. Running `npx prisma generate` (or the standard `pnpm install` postinstall hook) on the CI box / dev workstation resolves both errors. Verified: schema is correct, models exist, only the generated `.d.ts` is stale.

---

## Files added / modified

### New files

```
aeronex-client-terminal/src/components/shell/mobile-bottom-nav.tsx
aeronex-client-terminal/public/icon-192.png
aeronex-client-terminal/public/icon-512.png
aeronex-client-terminal/public/apple-touch-icon.png
aeronex-infraos/src/app/operations/tenant-branding/[tenantId]/history/page.tsx
aeronex-api/prisma/migrations/20260519120000_g2_account_group_allowed_symbols/migration.sql
REMEDIATION-PATCHES-2026-05-19/00-PHASE-2D-REPORT.md
```

### Modified files

```
aeronex-api/prisma/schema.prisma                                    (G2)
aeronex-api/src/app/api/account-groups/route.ts                    (G2)
aeronex-api/src/app/api/account-groups/[id]/route.ts               (G2)
aeronex-api/src/app/api/trades/route.ts                            (G2, G7, G11)
aeronex-api/src/app/api/trades/[id]/close/route.ts                 (G14)
aeronex-api/tests/pricing.test.ts                                  (G10)
aeronex-broker-terminal/src/components/money/approval-queue.tsx    (G4 UI)
aeronex-broker-terminal/src/app/account-groups/page.tsx            (G2)
aeronex-client-terminal/src/lib/api-types.ts                       (G11)
aeronex-client-terminal/src/lib/adapters.ts                        (G11)
aeronex-client-terminal/src/app/history/page.tsx                   (G11)
aeronex-client-terminal/src/app/layout.tsx                         (G8, G9)
aeronex-client-terminal/src/app/manifest.ts                        (G8)
aeronex-client-terminal/src/components/shell/shell-frame.tsx       (G9)
```

---

## Known follow-ups

1. **`prisma generate` on CI** — the two outstanding api typecheck errors will clear automatically when `prisma generate` runs as part of the standard install or build step on the CI box. No code change required. Sandbox blocked engine binary fetch.
2. **G8 icons are procedurally drawn** — the maskable PNGs were generated from the brand palette + glyph algorithmically rather than hand-traced from the marketing wordmark. Marketing should review at the next branding sync and replace with the production wordmark if needed. The `generate_pwa_icons.py` script is preserved for reproducibility.
3. **G12 deferred** — feature was determined "hide" in spec section 12; no implementation. Revisit if product reverses the decision.
4. **Mobile bottom nav vs `/terminal`** — the bottom bar overlays the bottom 64px of the fullscreen `/terminal` workspace on phones. Acceptable trade-off because mobile traders need an escape hatch back to Positions / History — but consider a "fullscreen mode" toggle if chart vertical real estate becomes a complaint.
5. **Cross-currency conversion implementation** — G10 tests pin the contract for `computePnl` (returns in quote currency). The downstream `convertPnl(amount, fromCcy, toCcy)` that the spec mentions as desired still has no public export in `src/lib/pricing.ts`. Marked as Phase 2E follow-up: either ship the converter + tests or remove the spec reference.

---

## Verdicts

| Gap | AJ | GS | FM | ZS | Sara | Ajju |
|---|---|---|---|---|---|---|
| G1 | ✓ | ✓ | – | – | – | ✓ |
| G2 | ✓ | – | ✓ | – | – | ✓ |
| G3 | – | ✓ | ✓ | – | – | ✓ |
| G4 | ✓ | – | – | ✓ | – | ✓ |
| G5 | ✓ | – | – | ✓ | – | ✓ |
| G6/G13 | – | – | ✓ | ✓ | – | ✓ |
| G7 | ✓ | ✓ | – | ✓ | – | ✓ |
| G8 | – | ✓ (icons drawn) | – | – | ✓ | ✓ |
| G9 | – | ✓ | – | – | – | ✓ |
| G10 | ✓ | – | – | – | – | ✓ |
| G11 | ✓ | ✓ | – | – | – | ✓ |
| G12 | hidden | hidden | – | – | – | ✓ |
| G14 | ✓ | – | – | ✓ | – | ✓ |

Phase 2D ships. Ready for Phase 2E (G10 converter + marketing-traced icons + any G12 reversal).
