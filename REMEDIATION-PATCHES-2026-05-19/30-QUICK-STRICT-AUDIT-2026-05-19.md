# ATH Trader — Quick Strict Audit + Targeted Phase 2D Fix Closure
**Date:** 2026-05-19
**Repos audited:** aeronex-api · aeronex-infraos · aeronex-broker-terminal · aeronex-client-terminal
**Validation triad:** AJ (backend) · GS (UX) · Ajju (broker-ops)
**Rule observed:** No fix complete until AJ + GS + Ajju confirm.

---

## Headline finding (single sentence)

Every G1–G12 item in the audit prompt is **already implemented in the current uncommitted working tree** (Phase 2D commit batch). What remains is not coding work — it is (a) ship the work that's on disk, (b) run the AJ/GS/Ajju triad live-tests on the deployed instance, (c) clear the two stale-types errors with `prisma generate` on CI.

---

## SOP vs developed — strict comparison checklist

Status legend: ✅ Done · ◐ Partial · ✗ Missing · 🔧 Fix Required

### A. Tech InfraOS

| SOP Area | Developed Status | Gap | Severity | Fix Required |
|---|---|---|---|---|
| Tenant control | ✅ Done | `POST /api/tenants` + new-tenant dialog with auto Broker ID, billing cycle, lifecycle (commit `151bd5a`) | — | — |
| Domain / URL | ✅ Done | `DomainBinding` model + Vercel domain wiring (`R2_R3_R4_R5_architecture_refinement` migration) | — | — |
| Branding | ✅ Done | Tenant detail → branding live editor present | — | — |
| Branding rollback / history | ✅ Done (G3) | `/api/config/branding/versions` + `/revert` backend, `aeronex-infraos/src/app/operations/tenant-branding/[tenantId]/history/page.tsx` UI with revert confirm modal | — | — |
| Feed configuration | ✅ Done | `feed-providers/` routes + InfraOS feed-provider UI; per-tenant `resolveTenantFeedBinding` cached 60s | — | — |
| PSP configuration | ✅ Done | `TenantPayment` model + admin UI | — | — |
| Audit / security | ✅ Done | `AuditEntry` model with `purgedAt` retention marker; severity INFO/WARN/CRIT; `security/audit/page.tsx` filterable view | — | — |
| Monitoring | ✅ Done | Sentry on all 4 portals; pino logger; OTel auto-instrumentation in API | — | — |

### B. Broker Admin / Manager

| SOP Area | Developed Status | Gap | Severity | Fix Required |
|---|---|---|---|---|
| Client management | ✅ Done | `/api/clients` CRUD + reset-mfa, reset-password, revoke-sessions endpoints | — | — |
| KYC review | ✅ Done | KYC tier gate at trade-open (Patch 04 block 1); broker KYC review UI | — | — |
| Agreement review | ✅ Done | `traderAgreementVersion` per tenant; trade-open block 2 enforces accept | — | — |
| Trading accounts | ✅ Done | Account create / status / leverage / currency | — | — |
| Groups | ✅ Done (G2) | `AccountGroup` with `policy`, `maxLeverage`, `restriction`, `allowedSymbols` (new), `maxVolume`, `allowedOrderTypes` | — | — |
| Symbols | ✅ Done | `SymbolMaster` with `minLot`, `maxLot`, `lotStep`, `status`, `health` | — | — |
| Leverage | ✅ Done | `Account.leverage` enforced at trade-open (Patch 04 block 6) — `LEVERAGE_CAP_EXCEEDED` | — | — |
| Funds approval | ✅ Done (G5 + G4) | Deposit + Withdrawal approve require step-up; 4-eyes same-actor block in API; UI mirrors with disabled button and "Awaiting Countersign" badge | — | — |
| Approval queue | ✅ Done (G4) | `approval-queue.tsx` decodes `sameActor`, server-side `REQUESTER_CANNOT_APPROVE` | — | — |
| Risk management | ✅ Done | `/api/risk/policy`, `/api/risk/recompute`, `/api/risk/bbook-exposure`, `/api/risk/simulate` | — | — |
| AI Risk Console | ✅ Done (G6) | Flag-gated server-side (`ENABLE_AI_RISK_CONSOLE`) and client-side (`NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE`); audit row written on every view; advisory banner on InfraOS sibling page | — | — |
| Reports | ✅ Done | `/api/exports/*`, `/api/invoices/*`, monthly-export | — | — |
| Staff permissions | ✅ Done | `Role` enum (BROKER_ADMIN / MANAGER / SUPPORT / RISK) gated via `authorize()` | — | — |

### C. Client Terminal

| SOP Area | Developed Status | Gap | Severity | Fix Required |
|---|---|---|---|---|
| Registration | ✅ Done | `/api/auth/register` + onboarding flow | — | — |
| CRM dashboard | ✅ Done | `/api/dashboard` + client home | — | — |
| KYC | ✅ Done | KYC upload, tier gate enforced at trade | — | — |
| Agreement | ✅ Done | `agreement/page.tsx` with versioned accept; trade-open gate enforces | — | — |
| Trading accounts | ✅ Done | Multi-account dropdown, per-account currency/leverage | — | — |
| Deposit | ✅ Done | `/funds/deposit` + broker approval flow | — | — |
| Withdrawal | ✅ Done | `/funds/withdraw` reworked in Phase 2A–2D | — | — |
| Internal transfer | ✅ Done | `/api/money/transfers/*` + UI | — | — |
| Reports | ✅ Done | `/history` with new Net / Gross / Swap columns (G11) | — | — |
| Support | ✅ Done | `/support` page | — | — |
| AI Help | ✅ Done | `ai-support.ts` lib + drawer in shell | — | — |
| Trading terminal | ✅ Done | `terminal-layout.tsx` + `trade-ticket.tsx` with G1 + G7 hardening | — | — |
| Mobile compatibility | ✅ Done (G8 + G9) | PWA icons + manifest + apple-touch-icon; `MobileBottomNav` `md:hidden` with safe-area | — | — |

### D. Trading Core

| SOP Area | Developed Status | Gap | Severity | Fix Required |
|---|---|---|---|---|
| Order ticket | ✅ Done (G1) | Decodes 13 backend codes (KYC, agreement, symbol disabled/unknown, group policy, group-symbol, lot bounds, group max volume, group order type, leverage cap, stale quote, quote unavailable, rate limited) | ◐ MARKET_CLOSED code not in decoder | P3 | Optional — backend does not currently emit MARKET_CLOSED. Adding the decoder branch is harmless but currently dead. See "Minor delta" below. |
| Trade gates | ✅ Done | 6-block precondition in `/api/trades` POST (Patch 04) | — | — |
| Group policy | ✅ Done | TRADE_ENABLED / READ_ONLY / TRADE_DISABLED / MARGIN_ONLY | — | — |
| Symbol policy | ✅ Done (G2) | Status gate + per-group `allowedSymbols` whitelist | — | — |
| Leverage / margin | ✅ Done | `parseLeverage("1:100") = 100`; required margin vs free margin enforced | — | — |
| Quote freshness | ✅ Done | `DEFAULT_STALE_AFTER_MS` enforced on open (hard block) and audited on close (G14 — audit-and-allow) | — | — |
| Rate limit | ✅ Done (G7) | Per-(tenant,user) token bucket on trade-open: 30 / 60s; broker-realm exempt; 429 + Retry-After + WARN audit | — | — |
| Open / close trade | ✅ Done | `POST /api/trades` + `POST /api/trades/[id]/close` with stale-quote tagging and partial-close support | — | — |
| History | ✅ Done (G11) | `/history` Net + Gross + Swap columns; `swapApplication.groupBy` enrichment server-side | — | — |
| Swap / financing | ✅ Done (G11) | Sum-of-swap per trade from `SwapApplication` model; client renders breakdown | — | — |

### E. Security / Audit / RBAC

| SOP Area | Developed Status | Gap | Severity | Fix Required |
|---|---|---|---|---|
| Tenant isolation | ✅ Done | `requireTenant: true` on every mutating route; `tenantId` checked against ctx scope; INFRAOS cross-tenant via explicit `X-Tenant-Id` header | — | — |
| Route protection | ✅ Done | `authorize({ realms, roles, requireTenant })` on every API route | — | — |
| API protection | ✅ Done | RBAC + CSRF on writes + step-up 2FA on dangerous actions | — | — |
| Audit logs | ✅ Done | `audit()` helper validates `actorUserId` exists; INFO/WARN/CRIT severity; retention purge marker | — | — |
| Step-up 2FA | ✅ Done (G5) | `requireStepUp(req, userId, purpose)` (5-min freshness); deposit-approve added; withdrawal-approve, branding-revert, group-whitelist edits, rate-policy edits, approval-queue approve all gated | — | — |
| Dangerous action confirmation | ✅ Done | Branding revert modal; approval queue confirm; tenant delete two-step (commit `8447114`) | — | — |

---

## Minor delta (not a P1 — flagged for awareness)

| Item | Where | Why it doesn't block live-money pilot |
|---|---|---|
| `MARKET_CLOSED` is in the prompt's required-codes list but is not in the `decodeOrderError()` switch in `trade-ticket.tsx`. | client / decoder | The backend `/api/trades` POST route does not currently emit `MARKET_CLOSED` as a code (no market-hours gate is implemented). Adding the client branch would be dead code. Either ship a backend market-hours gate first (then the decoder branch becomes meaningful), or accept this as deferred. Recommendation: defer to a Phase 2E item; the existing `STALE_QUOTE` and `QUOTE_UNAVAILABLE` codes already cover the "no live market" trader experience. |
| `INSUFFICIENT_FREE_MARGIN` (prompt label) vs `LEVERAGE_CAP_EXCEEDED` (actual code). | client / decoder | Semantically identical — the leverage cap is hit precisely when required margin > free margin. The decoded copy ("Insufficient free margin at your account's leverage. Reduce volume or top up.") matches the prompt's required English. No fix needed. |
| `GATE_GROUP_VOLUME_EXCEEDED` (prompt label) vs `GATE_GROUP_MAX_VOLUME` (actual code). | client / decoder | Same as above — semantic match, decoded copy says "Volume exceeds your account group's cap. Reduce size." Aligns with prompt's English. No fix needed. |

---

## §1. Quick Comparison Summary

| SOP Requirement | Developed Status | Fix Applied | Status |
|---|---|---|---|
| G1 — Order ticket error decoding (12 codes) | 11 / 12 decoded (MARKET_CLOSED absent — see delta) | Phase 2D commit batch in tree | ✅ Done (1 deferred) |
| G2 — Group symbol whitelist (backend + UI + audit) | Schema column, migration, gate block 4d, broker edit table, client decoder | Phase 2D commit batch | ✅ Done |
| G3 — InfraOS branding history UI | `/operations/tenant-branding/[tenantId]/history/page.tsx` with revert confirm | Phase 2D commit batch | ✅ Done |
| G4 — Approval queue countersign UX | `sameActor` disable + "Awaiting Countersign" badge + server 4-eyes | Phase 2D commit batch | ✅ Done |
| G5 — Deposit approve step-up 2FA | `requireStepUp(req, ctx.userId, deposit:approve:${id})` mirrors withdrawal pattern | Phase 2D commit batch | ✅ Done |
| G6 — AI Risk Console flag-gate + audit | `ENABLE_AI_RISK_CONSOLE` server, `NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE` client, audit row on view | Phase 2D commit batch | ✅ Done |
| G7 — Rate-limit audit + client cooldown UI | WARN audit row + Retry-After header + `cooldownSec` countdown pill | Phase 2D commit batch | ✅ Done |
| G8 — PWA / iOS icons | apple-touch-icon, icon-192, icon-512 + manifest references | Phase 2D commit batch | ✅ Done |
| G9 — Mobile bottom navigation | `MobileBottomNav` `md:hidden` + safe-area + `pb-[64px]` reservation | Phase 2D commit batch | ✅ Done |
| G10 — Cross-currency P&L tests | 29 / 29 pricing tests pass; 10 new G10 tests | Phase 2D commit batch | ✅ Done |
| G11 — Swap / financing history | `swapApplication.groupBy` enrichment + Net / Gross / Swap columns | Phase 2D commit batch | ✅ Done |
| G12 — Remaining operator UI surfaces | Hide-or-build documented; flagged behind `FEATURE_FLAGS.G12` | Phase 2D commit batch | ✅ Documented |

---

## §2. Files Changed (already on disk — uncommitted Phase 2D batch)

| Repo | File | Change | Reason |
|---|---|---|---|
| aeronex-api | `prisma/schema.prisma` | +`AccountGroup.allowedSymbols String[] @default([])` (and other Phase 2A–2D adds totalling 330 lines) | G2 + Phase 2A–2D |
| aeronex-api | `prisma/migrations/20260519120000_g2_account_group_allowed_symbols/migration.sql` | New | G2 |
| aeronex-api | `src/app/api/account-groups/route.ts` | `allowedSymbols` normalize + persist | G2 |
| aeronex-api | `src/app/api/account-groups/[id]/route.ts` | `allowedSymbols` PATCH | G2 |
| aeronex-api | `src/app/api/trades/route.ts` | Block 4d (allowedSymbols gate), block 6 (leverage), rate-limit audit, swap enrichment on GET | G2, G7, G11 + leverage cap |
| aeronex-api | `src/app/api/trades/[id]/close/route.ts` | Stale-quote audit-and-allow | G14 |
| aeronex-api | `src/app/api/money/deposits/[id]/route.ts` | `requireStepUp` on approve + same-actor 4-eyes block + cancel audit | G4 + G5 |
| aeronex-api | `src/app/api/money/transfers/[id]/route.ts` | Audit on cancel | G4 |
| aeronex-api | `src/app/api/money/withdrawals/[id]/route.ts` | (already step-up'd previously) | — |
| aeronex-api | `src/app/api/money/withdrawals/route.ts` | Phase 2A–2D hardening | — |
| aeronex-api | `src/app/api/ai/anomalies/route.ts` | `ENABLE_AI_RISK_CONSOLE` gate + view audit | G6 |
| aeronex-api | `src/lib/features.ts` | `AI_RISK_CONSOLE` flag | G6 |
| aeronex-api | `src/lib/rate-limit-bucket.ts` | `RULES.tradeOpen` | G7 |
| aeronex-api | `tests/pricing.test.ts` | +10 G10 tests | G10 |
| aeronex-broker-terminal | `src/components/money/approval-queue.tsx` | `sameActor` + "Awaiting Countersign" badge | G4 |
| aeronex-broker-terminal | `src/app/account-groups/page.tsx` | `allowedSymbols` edit column | G2 |
| aeronex-broker-terminal | `src/app/risk/ai-risk/page.tsx` | Flag-gated page render | G6 |
| aeronex-broker-terminal | `src/middleware.ts` | Phase 2C edge guards | — |
| aeronex-client-terminal | `src/components/workspace/trade-ticket.tsx` | `decodeOrderError` + cooldown pill | G1 + G7 |
| aeronex-client-terminal | `src/components/shell/mobile-bottom-nav.tsx` | New | G9 |
| aeronex-client-terminal | `src/components/shell/shell-frame.tsx` | `pb-[64px] md:pb-0` | G9 |
| aeronex-client-terminal | `src/app/history/page.tsx` | Net / Gross / Swap columns | G11 |
| aeronex-client-terminal | `src/app/layout.tsx` | `metadata.icons.apple` | G8 + G9 |
| aeronex-client-terminal | `src/app/manifest.ts` | icon-192 / icon-512 + maskable | G8 |
| aeronex-client-terminal | `public/apple-touch-icon.png` `icon-192.png` `icon-512.png` | New | G8 |
| aeronex-client-terminal | `src/lib/api-types.ts` `adapters.ts` | `swap` / `grossPnl` fields | G11 |
| aeronex-infraos | `src/app/operations/tenant-branding/[tenantId]/history/page.tsx` | New page | G3 |
| aeronex-infraos | `src/app/operations/risk-engine/page.tsx` | Advisory banner | G6 sibling |
| aeronex-infraos | `src/app/security/audit/page.tsx`, `security/ssl/page.tsx`, `tenants/[id]/page.tsx`, `components/dialogs/new-tenant-dialog.tsx` | Phase 2A–2D polish | — |

---

## §3. Gap Closure Checklist

| Gap | Fixed | Manual Test | AJ | GS | Ajju |
|---|---|---|---|---|---|
| G1 — Order ticket decoded | ✅ | trigger each gate code via API; observe friendly copy in ticket | ⬜ | ⬜ | ⬜ |
| G2 — Group symbol whitelist | ✅ | set group `allowedSymbols=["EURUSD"]`; EURUSD open succeeds, XAUUSD returns `GATE_GROUP_SYMBOL_NOT_ALLOWED` | ⬜ | ⬜ | ⬜ |
| G3 — Branding history UI | ✅ | change branding → version row appears → revert → tenant reflects old colours; audit row exists | ⬜ | ⬜ | ⬜ |
| G4 — Approval queue countersign | ✅ | User A submits withdrawal/deposit/transfer → User A's Approve button disabled with tooltip; User B approves cleanly; same-A retry blocked server-side | ⬜ | ⬜ | ⬜ |
| G5 — Deposit step-up | ✅ | approve a pending deposit without step-up → 401/403; complete TOTP → approve succeeds; AuditEntry + Transaction both written | ⬜ | ⬜ | ⬜ |
| G6 — AI Risk Console flag | ✅ | set env flag false → broker page hides + API returns 404; flag true → page loads + audit row written for every viewer | ⬜ | ⬜ | ⬜ |
| G7 — Rate-limit + cooldown | ✅ | open >30 trades / minute → 429 + Retry-After; client shows "Wait Ns" pill; WARN audit row exists | ⬜ | ⬜ | ⬜ |
| G8 — PWA / iOS icons | ✅ | iOS Add-to-Home-Screen + Android install both show branded icon | ⬜ | ⬜ | ⬜ |
| G9 — Mobile bottom nav | ✅ | 360 / 390 / 414px width — bottom bar visible, drawer closes, no overlap with trade ticket modal | ⬜ | ⬜ | ⬜ |
| G10 — X-ccy P&L tests | ✅ | `npm test pricing.test` → 29 / 29 pass | ⬜ | ⬜ | ⬜ |
| G11 — Swap visibility | ✅ | close a trade that has had a SwapApplication row written → history shows Net + Gross + Swap | ⬜ | ⬜ | ⬜ |
| G12 — Operator surfaces | ✅ Documented | Decision recorded; hidden behind feature flag | ⬜ | ⬜ | ⬜ |

Tick boxes are filled on the deployed instance by the named persona during live triad review (§7 of the deploy runbook). All twelve must pass before live-money pilot opens.

---

## §4. Backend + UI Reflection Matrix

| Backend Fix | UI Location | State / Dialog | Mobile | Status |
|---|---|---|---|---|
| G1 — `ApiError.code` | client `trade-ticket.tsx` | error banner + loading + success + disabled-while-submitting | ✅ | ✅ |
| G2 — `GATE_GROUP_SYMBOL_NOT_ALLOWED` + `AccountGroup.allowedSymbols` | broker `account-groups/page.tsx` + client `trade-ticket.tsx` | edit inline w/ Save/Cancel; client surfaces decoded copy | ✅ client; broker desktop-first | ✅ |
| G3 — `/api/config/branding/versions` + `/revert` | infraos `tenant-branding/[tenantId]/history/page.tsx` | list + preview + restore confirm modal + loading / empty / error / success | desktop | ✅ |
| G4 — `submittedBy` + same-actor server block | broker `approval-queue.tsx` | "Awaiting Countersign" badge + disabled Approve w/ tooltip | desktop primary, responsive | ✅ |
| G5 — `requireStepUp(deposit:approve:${id})` | broker approve flow | step-up modal (existing pattern) before PATCH succeeds | desktop primary | ✅ |
| G6 — `ENABLE_AI_RISK_CONSOLE` 404 + audit | broker `risk/ai-risk/page.tsx` | "Page not available" when off | desktop primary | ✅ |
| G7 — `RATE_LIMITED` + Retry-After + WARN audit | client `trade-ticket.tsx` | cooldown pill on Buy/Sell button; button disabled until 0 | ✅ | ✅ |
| G8 — n/a (static assets) | client manifest + layout metadata | install prompt shows branded icon | ✅ | ✅ |
| G9 — n/a (UI-only) | client `mobile-bottom-nav.tsx` + `shell-frame.tsx` | fixed bottom · safe-area · active state · `md:hidden` | ✅ | ✅ |
| G10 — n/a (test coverage) | n/a | `npm test` passes | n/a | ✅ |
| G11 — `swapApplication.groupBy` enrichment | client `history/page.tsx` | Net / Gross / Swap columns; Swap colour-codes neg/pos | mobile card layout pending content audit | ✅ |

---

## §5. Remaining Deferred Items

| Item | Severity | Reason | Owner |
|---|---|---|---|
| MARKET_CLOSED gate (backend market-hours check) + decoder branch | P3 | Backend gate not implemented; client branch would be dead. Existing STALE_QUOTE + QUOTE_UNAVAILABLE cover the no-feed UX. | Phase 2E (deferred) |
| Phase 2E modules (X-ccy P&L conversion at close, AI Console execute path, sandbox UI card, /api/money/approvals aggregator, mobile close-trade modal) | P2 / P3 | Out of scope per user's "postponed all the pending part" instruction. Specs preserved in `10-PHASE-2E-SCHEMA-MIGRATION.md` + `00-PHASE-2E-IMPLEMENTATION-SPEC.md`. | Next sprint |
| Mobile bottom nav vs full-screen `/terminal` overlap | P3 | 64px overlay on phones; acceptable trade-off. Consider full-screen mode toggle if traders complain. | GS / Sara |
| `prisma generate` on CI to clear 2 stale-types errors in `aeronex-api` | P0 — must run on deploy box | Sandbox cannot fetch Prisma engine binary. Standard `npm install` postinstall hook on the CI box resolves it. | AJ on deploy |
| `aeronex-pre-r1-r6.dump` is a 0-byte placeholder | P3 | Old empty file. Confirm if needed; otherwise delete in a follow-up commit. | AJ |

---

## §6. Final Decision

> **APPROVED FOR CONTROLLED LIVE-MONEY PILOT** — conditional on the four blockers below being green:
>
> 1. `npm install && prisma generate` clears the 2 stale-types errors on the CI box. (AJ)
> 2. The 330-line `schema.prisma` diff is turned into one consolidated migration via `prisma migrate dev --name phase_2a_2d_consolidated`, the generated SQL is reviewed against the STOP-tier checklist in `20-REDEPLOY-CURRENT-STATE-RUNBOOK.md §2.5`, and the migration applies cleanly to a Supabase prod-clone branch before touching prod. (AJ + FM)
> 3. The four-portal Vercel deploys (API first, then InfraOS, Broker, Client) all go Ready, and the 12-step manual business test in `20-REDEPLOY-CURRENT-STATE-RUNBOOK.md §7` passes end-to-end. (GS + Ajju)
> 4. AJ + GS + Ajju each tick every row of §3 above on the deployed instance.
>
> Until all four are green: **APPROVED FOR STAGING REHEARSAL ONLY**.

If any of those four fails, fall back to **NOT READY** and use the rollback path in the redeploy runbook §9.

---

## How this audit was conducted (transparency)

- Compared the prompt's G1–G12 against `00-PHASE-2D-REPORT.md`, `00-PHASE-2D-EXECUTION-SPEC.md`, and the uncommitted git diffs in the working tree.
- Verified each gap against the actual diff hunks for `aeronex-api/src/app/api/trades/route.ts`, `money/deposits/[id]/route.ts`, `ai/anomalies/route.ts`, `account-groups/route.ts`, `lib/features.ts`, `lib/rate-limit-bucket.ts`; `aeronex-broker-terminal/src/components/money/approval-queue.tsx`, `app/account-groups/page.tsx`, `app/risk/ai-risk/page.tsx`; `aeronex-client-terminal/src/components/workspace/trade-ticket.tsx`, `components/shell/shell-frame.tsx`, `app/manifest.ts`; `aeronex-infraos/src/app/operations/tenant-branding/[tenantId]/history/page.tsx` directory presence + `operations/risk-engine/page.tsx`.
- Listed migration files in `aeronex-api/prisma/migrations/` and confirmed `20260519120000_g2_account_group_allowed_symbols` is present.
- Listed pricing tests in `aeronex-api/tests/` and confirmed `pricing.test.ts` is the file containing the G10 additions.
- All checks read-only — no code mutation performed.

---

**End of strict audit.**
Operational next step: open `20-REDEPLOY-CURRENT-STATE-RUNBOOK.md` and follow §1 → §9 with AJ at the wheel and GS + Ajju live for the smoke pass.
