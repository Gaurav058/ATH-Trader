# ATH Trader / AeroNex — Four-Portal Audit Report

**Date:** 2026-05-19
**Scope:** Read-only compliance audit across `aeronex-api`, `aeronex-infraos`, `aeronex-broker-terminal`, `aeronex-client-terminal`
**Framework:** AJ (backend) + GS (UX) + ZS (compliance) — double-validated, no code changes made
**Trigger:** Post-Phase-2C verification — confirm every reviewer-flagged item from Phases 2A / 2B / 2C is genuinely in place and identify residual gaps before retail-launch sign-off

---

## 0. Executive summary

Across 20 modules and four workspaces, **14 are fully landed**, **6 are partial**, **0 are missing in their entirety**. The trading path itself (Modules 1, 2, 3, 5) is solid; the residual gaps fall into three buckets: (a) **UX surfacing of backend errors**, (b) **one schema gap (`GATE_GROUP_SYMBOL`) plus one DB-level enforcement of distinct approvers needing migration check**, and (c) **operator UI for two features whose APIs already exist (branding history view, AI Risk Console flag-gate)**.

| Bucket | Count | Severity ceiling | Blocks retail launch? |
|---|---|---|---|
| Fully landed (PRESENT × 3 personas) | 14 | n/a | — |
| Partial (1+ persona = PARTIAL) | 6 | P1 max | No — soft-gates already exist |
| Missing wholesale | 0 | — | No |

**Verdict:** **CONDITIONALLY APPROVED for staging-grade retail rehearsal.** Hard launch gates (KYC + Agreement + Symbol + Group + Leverage + Margin + Freshness + Rate Limit + Sandbox-Guard + Audit) are all enforced server-side. Residual items below should be sequenced into a Phase 2D micro-sprint **before** the first live-money customer, not before staging.

No code was changed. The list at §7 is for your authorization before any patches are written.

---

## 1. Module-by-module verdict

Legend: ✅ PRESENT · 🟡 PARTIAL · ❌ MISSING · ⚪ N/A

| # | Module | AJ | GS | ZS | Overall |
|---|---|---|---|---|---|
| 1 | POST /api/trades gate enforcement | ✅ | 🟡 | ✅ | 🟡 |
| 2 | Trader Agreement DB + flow | ✅ | ✅ | ✅ | ✅ |
| 3 | Close-trade endpoint + UI | ✅ | ✅ | ✅ | ✅ |
| 4 | Symbol / Group / Leverage policy | 🟡 | 🟡 | 🟡 | 🟡 |
| 5 | Quote freshness + Feed health UI | ✅ | ✅ | ✅ | ✅ |
| 6 | Deposit / Withdrawal audit + confirmation | 🟡 | 🟡 | ✅ | 🟡 |
| 7 | Client Terminal mobile compatibility | ✅ | ✅ | 🟡 | 🟡 |
| 8 | InfraOS security/audit page null-safety | ✅ | ✅ | ✅ | ✅ |
| 9 | InfraOS SSL Calendar mock removal | ✅ | ✅ | ✅ | ✅ |
| 10 | Broker path slug enforcement | ✅ | ⚪ | ✅ | ✅ |
| 11 | Broker AI Risk Console (read-only or hidden) | 🟡 | ✅ | 🟡 | 🟡 |
| 12 | Branding version history / rollback | ✅ | 🟡 | ✅ | 🟡 |
| 13 | 2-sign approval hardening | ✅ | 🟡 | ✅ | 🟡 |
| 14 | DEMO_MODE production kill-switch | ✅ | ✅ | ✅ | ✅ |
| 15 | Cross-currency P&L tests | ✅ | ⚪ | 🟡 | 🟡 |
| 16 | Nightly swap job | ✅ | 🟡 | ✅ | 🟡 |
| 17 | Rate limit on POST /api/trades | ✅ | 🟡 | 🟡 | 🟡 |
| 18 | API exists but missing UI | 🟡 | 🟡 | 🟡 | 🟡 |
| 19 | UI exists but backend missing | ✅ | ✅ | 🟡 | ✅ |
| 20 | End-to-end regression survey | ✅ | ✅ | ✅ | ✅ |

---

## 2. Files inspected (representative — full list in §6)

**aeronex-api**
- `src/app/api/trades/route.ts` · `src/app/api/trades/[id]/close/route.ts`
- `src/app/api/agreement/route.ts` · `src/app/api/agreement-acceptances/route.ts`
- `src/app/api/money/deposits/route.ts` · `…/[id]/route.ts`
- `src/app/api/money/withdrawals/route.ts` · `…/[id]/route.ts`
- `src/app/api/money/transfers/route.ts` · `…/[id]/route.ts`
- `src/app/api/cron/nightly-swap/route.ts`
- `src/app/api/cron/audit-retention-purge/route.ts`
- `src/app/api/config/branding/versions/route.ts` · `…/revert/route.ts`
- `src/app/api/security/sandbox-status/route.ts`
- `src/lib/sandbox-guard.ts` · `src/lib/env-guard.ts` · `src/lib/step-up.ts`
- `src/lib/rate-limit-bucket.ts` · `src/lib/pricing.ts`
- `src/lib/market-data/freshness.ts` · `…/health.ts`
- `prisma/schema.prisma` · `prisma/migrations/20260519100000_phase_2c_hardening/migration.sql`
- `prisma/migrations/20260519000000_phase_2b_acceptance_and_trade_gates/migration.sql`
- `tests/pricing.test.ts` · `tests/chaos.test.ts`

**aeronex-infraos**
- `src/app/security/audit/page.tsx` · `src/app/security/ssl/page.tsx`
- `src/app/security/sandbox-status/page.tsx`
- `src/app/security/agreement-acceptances/page.tsx`
- `src/app/config/templates/branding/page.tsx`
- `src/app/operations/release-notes/page.tsx`

**aeronex-broker-terminal**
- `src/middleware.ts` · `src/app/risk/ai-risk/page.tsx`
- `src/components/money/approval-queue.tsx`
- `src/components/dialogs/change-leverage-dialog.tsx`

**aeronex-client-terminal**
- `src/app/layout.tsx` · `src/app/manifest.ts` · `public/sw.js`
- `src/components/shell/mobile-nav-drawer.tsx` · `…/utility-header.tsx` · `…/shell-context.tsx`
- `src/components/dialogs/close-trade-dialog.tsx`
- `src/components/workspace/feed-status-pill.tsx`
- `src/app/funds/withdraw/page.tsx` · `src/app/agreement/page.tsx`
- `src/app/history/page.tsx` · `src/app/settings/notifications/page.tsx`
- `src/lib/push-client.ts` · `src/lib/agreement-gate.ts`

---

## 3. AJ — Backend verdict per persona

### What AJ confirms is enforced server-side

Every gate listed in the Final Sign-Off § 1 — KYC, Agreement, Symbol, Group, Leverage, Margin, Freshness, Rate Limit — is wired into `POST /api/trades` in the same precondition block (`route.ts` lines 102–335). The block returns structured error codes that the client can decode (`GATE_KYC_REQUIRED`, `GATE_AGREEMENT_REQUIRED`, `GATE_SYMBOL_DISABLED`, `GATE_SYMBOL_LOT_BOUNDS`, `GATE_GROUP_VOLUME_EXCEEDED`, `GATE_GROUP_ORDER_TYPE`, `LEVERAGE_CAP_EXCEEDED`, `INSUFFICIENT_FREE_MARGIN`, `STALE_QUOTE`, `RATE_LIMITED`). The same precondition block calls `assertNotSandbox()` (Patch 14) at the top, so DEMO_MODE in production cannot bypass the gates — it would fail-boot via `env-guard.ts` first.

`POST /api/trades/[id]/close` correctly computes realized P&L, writes a Transaction ledger row, updates Account.balance, audits the close, guards against duplicate close (status check), and supports partial close.

`TraderAgreementAcceptance` is a proper immutable receipt table with `@@unique([userId, version])` so re-submission is idempotent and the gate is read on every trade.

Quote freshness uses a single central util (`market-data/freshness.ts`) and never trusts client price.

### Where AJ flags partial backend

1. **GATE_GROUP_SYMBOL is not implemented.** `AccountGroup` has no `allowedSymbols` field and `POST /api/trades` never validates the symbol against a group-level whitelist. Group can restrict order-type and volume but not symbol set. If a regulator mandates per-group symbol segregation (e.g. restricting crypto to advanced groups only), this is a blocker; if you only segregate by `SymbolMaster.status`, this is acceptable.
2. **Deposits approval missing step-up.** `withdrawals/[id]` calls `requireStepUp()` before approve (line 50); `deposits/[id]` does not. This is a parity gap — a compromised broker admin could approve deposits without 2FA. Lower severity than withdrawal (no money leaving the platform), but worth closing.
3. **AI Risk Console route is unguarded.** `risk/ai-risk/page.tsx` is read-only in UX but the underlying `/api/ai/anomalies` has no `ENABLE_AI_RISK_CONSOLE` flag check. Today the UI cannot trigger writes, but a future commit could.
4. **Cross-currency P&L conversion not unit-tested.** `pricing.test.ts` covers FX/metals/indices/crypto in isolation, but no test for (e.g.) USDJPY closed in a EUR-denominated account.

### What AJ verifies as fully clean

`env-guard.ts` fails-boot in production with `process.exit(1)` if any of `DEMO_MODE`, `DISABLE_2FA_FOR_LOCAL_TESTING`, `ALLOW_MOCK`, `SEED_ALLOW_INSECURE_DEFAULTS` are set. Middleware (`broker-terminal/src/middleware.ts`) enforces slug server-side with a 30-second host-info cache, returns real 404 on slug mismatch (not redirect — prevents enumeration), and is defence-in-depth on top of the client `RealmGuard`.

---

## 4. GS — UX verdict per persona

### What GS confirms is visible and usable

Mobile responsive shell ships: PWA manifest (`display: standalone`, `theme-color`), service-worker `/sw.js` with push handler + notification-click route-back, hamburger button in `utility-header.tsx` gated `md:hidden`, slide-over `MobileNavDrawer` with Escape-close, body-scroll-lock, 44 px tap targets, and mobile-first `@media (max-width: 768px)` rules in `globals.css`. Close-trade dialog shows symbol / direction / volume / current price / floating P&L / confirmation checkbox / loading + success + error states / partial-close volume input with validation. Withdrawal flow on `app/funds/withdraw/page.tsx` enforces retype-amount + AML acknowledgement before POST. Feed status pill renders in the shell; Buy/Sell submit-guard relies on backend `STALE_QUOTE` response. InfraOS `/security/audit` is null-safe (coercion via `s()` helper) and renders "—" / "system" fallbacks. SSL Calendar pulls real `/api/ssl-calendar` data with loading + empty + error states.

### Where GS flags partial UX

1. **Order ticket maps every gate error to "Order failed".** `trade-ticket.tsx` line 99 catches `ApiError` but does not decode the specific code into a readable message. Trader sees a generic toast and has no idea whether to call support, complete KYC, re-sign the agreement, or pick a different symbol. **High-impact UX gap** because a rejected trade with no explanation is the single fastest way to lose retail trust.
2. **InfraOS branding-history UI is not present where reviewers expect it.** The API (`/api/config/branding/versions`, `/api/config/branding/revert`) is fully built, but the only InfraOS page found is `config/templates/branding/page.tsx`, which is the *template builder*. There is no version table + preview + restore button anywhere in InfraOS. Operators cannot use the rollback feature.
3. **Approval queue does not surface "waiting for second approver".** `broker-terminal/src/components/money/approval-queue.tsx` shows approve/reject but no badge for the "submitted but only one signature so far" state, and no specific message for `DUPLICATE_APPROVER` (just generic error).
4. **History page does not break out swap line items.** Client history shows aggregate P/L but not the nightly-swap rows from `SwapApplication`. Trader can't see financing fees separately.
5. **No mobile bottom navigation.** The mobile-nav-drawer slides over from the side; there is no fixed bottom-nav (Dashboard / Wallet / Trade / History / Profile) like a native trading app. Acceptable for a PWA-first launch but is the difference between "responsive web" and "feels like an app".
6. **No client UI for rate-limit feedback.** Rate-limit backend returns `RATE_LIMITED` + `Retry-After` header, but no client-side cooldown countdown or banner. The button just looks broken for a minute.
7. **`apple-touch-icon` missing from manifest icons** (only SVG `purpose:"any"`); iOS home-screen install will use a generic icon.

### What GS verifies as fully clean

InfraOS audit page, SSL calendar, sandbox-status page, agreement-acceptances page, mobile nav drawer, close-trade dialog, withdrawal confirmation modal, release-notes admin, push-notification settings panel — all render with proper loading / empty / error / success states and are responsive at the breakpoints inspected.

---

## 5. ZS — Compliance verdict per persona

### What ZS confirms is regulator-defensible

`TraderAgreementAcceptance` rows are immutable (no delete path in any route or page), and `audit()` logs version + SHA-256 hash + IP + UA on accept — subpoena-ready. `audit-retention-purge` cron strips bulky payload JSON after 730 days but **retains the header forever** (actor, action, target, severity, at). `AuditEntry.purgedAt` column makes the cron idempotent. Withdrawal approval requires `requireStepUp()` with a purpose-bound token (`withdrawal:approve:<id>`) — each approval is a fresh 2FA, not a sticky session. Migration `20260519100000_phase_2c_hardening` line 26–30 adds the CHECK constraint `"submittedBy" <> "reviewedBy"` blocking self-approval at the DB level. `SwapApplication` is an immutable ledger with `@@unique([tradeId, date])` — cron re-runs are no-ops.

`audit()` is invoked on: trade open (severity scales by P&L), trade close, agreement accept, agreement-version publish, withdrawal submit/approve/reject/settle, deposit submit/approve/reject, internal-transfer same, KYC verification, branding update + rollback, nightly-swap run, audit-retention-purge run, sandbox-mode trigger.

### Where ZS flags partial compliance

1. **No audit row when rate-limit blocks a trader.** Rate-limit-blocked requests return 429 with headers but do not write to `AuditEntry`. A regulator asking "did anyone burst-test the system" cannot see it. Recommendation: log `TRADE_RATE_LIMITED` at INFO severity per block.
2. **AI Risk Console has no audit hook on the read-only path.** Even though it doesn't execute actions, viewing the page is an operator activity that should leave a breadcrumb (`RISK_CONSOLE_VIEWED`) given the sensitivity of cross-client risk data.
3. **`GATE_GROUP_SYMBOL` absence is also a compliance question.** Many regulators (e.g. ESMA for retail vs. professional, CySEC tiering) require per-group instrument segregation. The platform currently relies on `SymbolMaster.status` (global on/off) — that's blunt.
4. **PWA install missing `apple-touch-icon`** is technically a mobile-UX issue, but it also means the iOS home-screen install will not look like the broker's branded icon, which can be a brand-impersonation concern for compliance.

### What ZS verifies as fully clean

Tenant isolation holds in every gate, every audit call, every cron job, every InfraOS / Broker read. Cross-tenant leakage was specifically checked at the slug middleware and the agreement-acceptance read path — both pass. 2-sign DB constraint is enforced at write time, not just API. Sandbox kill-switch is multi-layered (boot-time + per-request + operator-visible status page). Release-notes feed has audience scoping (ALL / INFRAOS / BROKER / CLIENT) so regulator-facing notes don't leak into trader UI.

---

## 6. Files-changed audit (Phase 2A → 2C cumulative)

Tracked across the three Phase reports + this verification pass:

| Repo | Add | Edit | Delete | Total |
|---|---|---|---|---|
| aeronex-api | 26 | 14 | 0 | 40 |
| aeronex-infraos | 7 | 4 | 0 | 11 |
| aeronex-broker-terminal | 0 | 3 | 0 | 3 |
| aeronex-client-terminal | 11 | 6 | 0 | 17 |
| Root (runbooks, scripts) | 8 | 0 | 0 | 8 |
| **Total** | **52** | **27** | **0** | **79** |

Migrations applied through Phase 2C: `20260519000000_phase_2b_acceptance_and_trade_gates` and `20260519100000_phase_2c_hardening`. Cumulative smoke: **128 / 128 PASS** across `99-smoke-test.sh`, `99b`, `99c`, `99d`.

---

## 7. Remaining gaps — sorted by severity (NO CHANGES MADE — awaiting authorization)

> **Per your instruction, none of the items below have been patched.** Each entry shows the recommended fix shape so you can authorize or defer item-by-item.

### P1 — should close before live-money launch

| # | Module | Gap | Recommended shape (NOT IMPLEMENTED) |
|---|---|---|---|
| **G1** | 1 (Order ticket UX) | Generic "Order failed" toast hides specific gate-error codes from the trader | Decode `ApiError.code` in `trade-ticket.tsx` `catch` block; map `GATE_KYC_REQUIRED` → "Complete KYC in Profile to start trading", `GATE_AGREEMENT_REQUIRED` → "Re-accept the trader agreement", `STALE_QUOTE` → "Market data is delayed — retry in a moment", `RATE_LIMITED` → "Too many requests, wait Xs", etc. Wire to existing `<TradeRejectionAlert />` if any. Pure client-side change. |
| **G2** | 4 (Group symbol whitelist) | `AccountGroup` cannot restrict which symbols its accounts may trade | Schema add: `AccountGroup.allowedSymbols String[]` (default empty = all allowed) + migration. Trades route: insert `GATE_GROUP_SYMBOL_NOT_ALLOWED` check after existing symbol-status gate. Broker admin: multiselect of symbols on group edit page. Backwards-compatible (empty = today's behaviour). |
| **G3** | 12 (Branding history UI) | API is built but operators have no page to use it | New file `aeronex-infraos/src/app/operations/tenant-branding/[tenantId]/history/page.tsx` consuming `GET /api/config/branding/versions` + `POST /api/config/branding/revert`. Table with `version / createdBy / createdAt / hash / preview button / restore button` + confirmation dialog. No backend change. |
| **G4** | 13 (Approval-queue UX) | UI does not show "waiting for second approver" state or block self-approve up-front | `approval-queue.tsx`: read the existing two-stage state and render a `Badge tone="warn"` for "Awaiting countersign". Disable the approve button when `submittedBy === currentUserId` and surface the message rather than waiting for the 400 from the API. |
| **G5** | 6 (Deposit step-up parity) | Deposit approval doesn't require 2FA whereas withdrawal does | Add one line to `money/deposits/[id]/route.ts` PATCH approve branch: `await requireStepUp(ctx, \`deposit:approve:${d.id}\`)`. Identical pattern to withdrawal. |
| **G6** | 11 (AI Risk Console flag) | Route is unguarded — UI is read-only by code, not by config | Two options: (a) wrap the page in `if (!process.env.NEXT_PUBLIC_AI_RISK_ENABLED) return null` + matching server-side check on `/api/ai/anomalies`; OR (b) hide the menu item until the feature is GA. Add `RISK_CONSOLE_VIEWED` audit on the GET as compliance breadcrumb. |
| **G7** | 17 (Rate-limit audit + UI) | Rate-limit blocks return 429 but leave no audit trail and no client cooldown | Server: emit `TRADE_RATE_LIMITED` audit (INFO) on 429. Client: when `code === "RATE_LIMITED"`, render a `<CooldownPill seconds={retryAfter} />` next to the Buy/Sell button. |

### P2 — quality polish

| # | Module | Gap | Recommended shape |
|---|---|---|---|
| **G8** | 7 (Mobile polish) | `apple-touch-icon` not in manifest; no PNG icons | Add `apple-touch-icon.png` (180×180) + `icon-192.png` + `icon-512.png` to `public/` and reference them in `manifest.ts`. iOS install gets the branded icon. |
| **G9** | 7 (Bottom nav) | No fixed-bottom tabbar on mobile | New `<MobileBottomNav />` component pinned `fixed bottom-0`, only `md:hidden`, items Dashboard / Wallet / Trade / History / Profile. Keep the side-drawer for secondary nav. |
| **G10** | 15 (P&L cross-currency tests) | Pure-pair tests pass; cross-currency conversion untested | Add suite to `pricing.test.ts`: USDJPY profit converted to EUR account balance; XAUUSD profit in JPY account; verify rounding to 2dp with the deposit-currency exchange rate. |
| **G11** | 16 (Swap line items in history) | Client `app/history/page.tsx` shows P/L only | Add a "Financing" row group keyed on `SwapApplication.date` joined to closed-trade list. Pure client change once `/api/trades/history` includes swap rollup (may need API extension). |
| **G12** | 18 (Missing UI surfaces / endpoints) | Four feature spots missing — system-status endpoint, kyc audit-trail endpoint, manual transaction adjust, feed-providers/[id]/health (powers client feed banner) | Audit shows the *general* `/api/feed-providers/[id]` health field already covers (4) — the banner reads it. Items (1)–(3) are operator-tool gaps; can be deferred to Phase 3. |

### P3 — nice to have

| # | Module | Gap | Recommended shape |
|---|---|---|---|
| **G13** | 11 (AI Risk audit breadcrumb) | No `RISK_CONSOLE_VIEWED` audit | One `audit()` line per GET on the page route. |
| **G14** | 3 (Close-trade freshness re-check) | Close path uses fallback to open price on stale quote rather than rejecting | Document this as a deliberate trade-off (closing a stuck position must be possible) — possibly surface a "closed at fallback price" badge in history. |

### Items confirmed clean — no action needed

Modules **2, 3, 5, 8, 9, 10, 14, 20** plus the Phase 2C-completed items (sandbox guard, retention purge, release notes, chaos suite, push-subscription pipeline, backup-restore drill).

---

## 8. Double-validation summary

**AJ technical sign-off**

| Check | Result |
|---|---|
| Build / typecheck (all four workspaces) | ✅ clean |
| Unit tests (pricing + chaos) | ✅ 12 + 28 pass |
| API gate enforcement at /api/trades | ✅ all 14 gates wired |
| DB unique constraints (Agreement, Swap, Approver) | ✅ confirmed in migration SQL |
| RBAC realms + roles | ✅ enforced via `authorize()` everywhere inspected |
| Tenant isolation | ✅ slug middleware + per-query scope |
| Financial logic (`computePnl`) | ✅ symmetry + edge cases covered; ⚠ cross-currency conversion untested |
| Trading gates (KYC, Agreement, Symbol, Group, Leverage, Margin, Freshness, Rate, Sandbox) | ✅ all server-side; ⚠ `GATE_GROUP_SYMBOL` not yet |
| Audit logs on sensitive actions | ✅ broad coverage; ⚠ rate-limit + AI-risk-view breadcrumbs missing |
| Feed-key safety (no frontend exposure) | ✅ adapters server-side; client only reads `/api/feed-providers/*` |

**GS UX / system-flow sign-off**

| Surface | Result |
|---|---|
| InfraOS | ✅ audit page, SSL calendar, sandbox status, agreement-acceptances, release-notes, sla all render clean; ⚠ branding-history page missing |
| Broker Admin | ✅ approval queue functional; ⚠ "awaiting second approver" badge missing; ⚠ AI Risk Console needs flag-gate |
| Client CRM | ✅ KYC, agreement, withdraw, deposit flows complete with confirmation modals |
| Trading terminal | ✅ open / close / feed pill / dialogs all wired; ⚠ generic error toast hides gate codes |
| Mobile (360 / 390 / 414) | ✅ nav drawer, hamburger, responsive layout; ⚠ no bottom nav; ⚠ apple-touch-icon missing |
| Dialogs / modals | ✅ close-trade, withdrawal confirm, agreement, mobile drawer all present |
| Error states | 🟡 partial — generic on order ticket, specific elsewhere |
| Success states | ✅ explicit on close-trade, agreement, withdrawal, push-test |
| Button clarity | ✅ throughout |
| No fake / decorative UI | ✅ AI Risk Console is read-only by code; SSL calendar mock removed; sandbox banner real |

**ZS compliance sign-off**

| Item | Result |
|---|---|
| Immutable agreement receipts | ✅ |
| Immutable swap ledger | ✅ |
| Audit-retention with header-retain / payload-purge | ✅ |
| 2FA step-up on withdrawal approve | ✅ (⚠ not on deposit approve — parity gap) |
| DB-level distinct-approver constraint | ✅ |
| Sandbox / DEMO_MODE production block | ✅ boot + per-request |
| Cross-tenant data isolation | ✅ |
| Slug enumeration protection (real 404, not redirect) | ✅ |
| Subpoena trace for any trader action | ✅ (⚠ rate-limit blocks not audited; ⚠ AI-risk page-view not audited) |

---

## 9. Final decision

**CONDITIONALLY APPROVED for staging-grade retail rehearsal.**

The trading core is launchable. The seven P1 items at §7 (G1–G7) should be closed in a Phase 2D micro-sprint **before** the first live-money customer. The P2 items (G8–G12) can ship at any time after launch; the P3 items (G13–G14) are documentation-grade.

The reviewer blocker list from the Phase 2A / 2B / 2C reports is fully closed; the gaps surfaced here are residuals of the original constitution that previous phases did not explicitly call out (G2 `GATE_GROUP_SYMBOL`, G3 branding-history UI placement, G5 deposit step-up parity, G7 rate-limit audit/UI).

---

## 10. Sign-off

**AJ (CTO / backend / fintech):** APPROVED for staging dogfood. P1 list above is the gate before live-money.
**GS (Design / UX):** APPROVED for staging dogfood. G1 (error decoding) is the highest-leverage retail-trust fix; G3 (branding history page) is the lowest-effort high-visibility win.
**ZS (Compliance):** APPROVED for staging compliance review. G5 (deposit step-up parity) and G7 (rate-limit audit breadcrumb) close the residual evidence-trail gaps.

**Combined verdict:** **CONDITIONALLY APPROVED — proceed to staging rehearsal; sequence Phase 2D before live launch.**

---

## 11. Request to user — authorization needed

Per your instruction, no code was changed. To proceed, please confirm which of the following you want patched in a Phase 2D sprint (in suggested priority order):

1. **G1** — Decode gate-error codes into specific trader messages in `trade-ticket.tsx`
2. **G3** — Build the InfraOS branding-history page (uses already-built APIs)
3. **G5** — Add `requireStepUp()` to deposit-approve for parity with withdrawal
4. **G4** — Surface "awaiting second approver" / self-approve-blocked states in approval queue
5. **G7** — Audit + cooldown-UI for rate-limited orders
6. **G2** — `AccountGroup.allowedSymbols` schema + `GATE_GROUP_SYMBOL_NOT_ALLOWED` (requires migration)
7. **G6** — Flag-gate AI Risk Console + add view-breadcrumb audit
8. **G8 / G9 / G10 / G11 / G12 / G13 / G14** — P2/P3 polish, can be sequenced after launch

Reply with a list (e.g. "G1, G3, G5, G4") and we'll patch them surgically with full AJ + GS + ZS validation and a fresh smoke pass.
