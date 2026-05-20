# ATH Trader — Pre-Implementation Double-Validation Report
**Date:** 19 May 2026 · **Framework:** AJ + GS Constitution · **Reviewers:** AJ, GS, ZS, FM, Sara

This pass evaluates the **20-module remediation constitution** against the
**current state of the tree** (after patches 01–06 applied today). No new code
is written here. The verdict drives the next surgical batch.

## Reviewer panel

| Reviewer | Role | Lens |
|---|---|---|
| **AJ** | CTO / fintech backend architect | Server gates, RBAC, ledger, financial formulas |
| **GS** | Head of Design / UX | UI reflection, dialogs, mobile, operator clarity |
| **ZS** | Chief Compliance Officer | KYC, AML, agreement evidence, audit chain, regulatory |
| **FM** | Staff Platform Engineer | Migrations, idempotency, rate limits, observability |
| **Sara** | Head of Trader QA | End-to-end journey, error messaging, retail-broker parity |

---

## Module-by-module status (with evidence)

### ✅ Closed in current bundle (patches 01–06)

| Module | What landed | Evidence in tree |
|---|---|---|
| **M3** Close trade | `[id]/close/route.ts` + `bulk-close/route.ts` — atomic ledger via `recordTransaction`, severity-escalated audit | files present and functioning |
| **M8** /security/audit null-safe | Patch 01 — `s(v) = String(v ?? "")` coercion, memoised filter | `aeronex-infraos/src/app/security/audit/page.tsx` |
| **M9** SSL Calendar mock removed | Patches 03a + 03b — real `/api/ssl-calendar` from `DomainBinding`, no halcyonfx/apexmarkets/novatrade strings | endpoint + page rewired |
| **M10** Broker path-slug enforcement | Patches 05a + 05b — `/api/host-info` + edge middleware, 404 on mismatch, fail-open on transient errors | middleware grep shows `fetchPathSlug`, `expectedPrefix` |

### 🟡 Partially closed — needs additional surgical work

| Module | Current state | Gap vs constitution |
|---|---|---|
| **M1** Trade gates | 7 gates in patch 04: KYC, agreement, symbol.status, group.policy, quote freshness, leverage cap, quote-availability | Missing: **LOT_STEP_INVALID** (no min/max/step on `SymbolMaster`), **GATE_GROUP_ORDER_TYPE_NOT_ALLOWED** (no field on `AccountGroup`), **GATE_GROUP_VOLUME_EXCEEDED** (no `maxLot` on group), **MARKET_CLOSED** (no session model), **RATE_LIMITED** (lib exists, not wired). Schema migration required for lot/order-type/group volume. |
| **M2** Trader Agreement | `Tenant.traderAgreementVersion: Int?` + `User.acceptedTraderAgreementVersion: Int?` exist; gate enforced in patch 04 | **No** `TraderAgreementAcceptance` model · **no** `/api/trader-agreement/{current,status,accept}` routes · **no** InfraOS publisher UI · **no** Broker Admin client-status column · **no** Client Terminal accept modal. Constitution-grade compliance gap. |
| **M4** Symbol/Group/Leverage | Leverage cap and group `policy` enum enforced in patch 04 | `SymbolMaster` lacks `minLot/maxLot/lotStep/tickSize/swapLong/swapShort/sessionUtc`; `AccountGroup` lacks `maxLot/allowedSymbols/allowedOrderTypes/hedgingMode`. Schema migration required. |
| **M5** Quote freshness | Server gate done (patch 04 STALE_QUOTE). `/api/feed-providers/[id]` endpoint exists | **No** client-terminal feed-status banner. Operator dashboard reflection exists but client terminal trader sees nothing. |
| **M6** Deposit/Withdrawal | All state transitions audited (approve/reject/settle/fail/cancel). Backend complete. | **No withdrawal confirmation modal** in `funds/withdraw/page.tsx` — just a success toast. Fat-finger risk. |
| **M11** AI Risk Console | Pulls real data from `/api/ai/anomalies`. **No `onClick`/`apiPost` buttons found** — it is genuinely display-only today | Constitution wants explicit **ENABLE_AI_RISK_CONSOLE** flag + "Read-only · advisory" banner. Honest call: this is already 80% compliant; needs a feature flag and a more explicit label. |
| **M14** DEMO_MODE kill switch | `env-guard.ts` line 72 blocks `NEXT_PUBLIC_DEMO_MODE=1` in production | Production hard-fail confirmed at boot. **Constitution-compliant.** No client-terminal demo banner audit yet. |

### ❌ Not addressed — significant lift, deferred from current bundle

| Module | Status | Estimated effort |
|---|---|---|
| **M7** Client Terminal mobile (360–414px) | No PWA manifest, no `MobileNav`, no bottom-sheet patterns | **4–6 eng days** — needs design pass first |
| **M12** Branding version history | No `BrandingVersion` model, no restore UI | 2 eng days + migration |
| **M13** 2-sign approval DB-level | Only enforced ad-hoc in email-templates route, no unique constraint at DB | 1.5 eng days + migration |
| **M15** Cross-currency P&L tests | No tests under `aeronex-api/tests/` covering EURUSD/USDJPY/XAUUSD round-trips | 1 day, can borrow from `lp-fix-codec.test.ts` style |
| **M16** Nightly swap job | No swap fields on `SymbolMaster` or `Trade`. No cron worker | 2 days + migration · or **disable swap UI explicitly** until built |
| **M17** Rate-limit on /api/trades | `rate-limit.ts` lib exists; not imported in `trades/route.ts` | **1–2 hours** — small wire-up. Can land in next surgical batch. |
| **M18** API-exists-no-UI audit | `/api/system-status`, `/api/feed-providers/[id]/health`, agreement endpoints, etc. | 2 days survey + selective UI wiring |
| **M19** UI-exists-no-backend audit | Partly closed (SSL, AI Risk). Withdrawal modal + Trader Agreement UI still pending | overlaps with M2, M6 |
| **M20** End-to-end regression | Only after M2/M5/M6/M17 land | 1 day with two reviewers |

---

## Independent reviewer verdicts

### 🟢 AJ — CTO / backend architect

> "Patch 04 closed the critical trade-path bleed. Server now refuses unsafe
> opens with structured error codes. Close-trade, ledger atomicity, and tenant
> isolation are intact. **But** Section 4 of the constitution (M4) asks me to
> enforce policies that have no schema backing — `lotStep`, `allowedOrderTypes`,
> `maxLot` per group, swap fields. I will not write code that pretends to
> enforce a column that doesn't exist. **Verdict: APPROVED for INTERNAL TESTING
> after M17 rate-limit wires in. NOT READY for staging until M2 model + M4
> schema migration land.**"

### 🟡 GS — Head of Design / UX

> "Operator-facing fixes (audit page, SSL calendar, email drafts filter)
> are clean and ship-grade. **Two visible UX holes** remain:
> (1) Withdrawal in client terminal commits without a confirmation modal —
> this is a textbook fat-finger trap. (2) Client trader cannot see feed-status;
> they only learn the feed is degraded by hitting STALE_QUOTE on order
> rejection. **Mobile (M7) is the dominant unspoken risk.** Today's client
> terminal is desktop-only; on a phone the order panel overflows. **Verdict:
> APPROVED for INTERNAL TESTING (desktop). BLOCKED for retail release until
> M6 modal + M5 banner + M7 mobile land.**"

### 🟡 ZS — Chief Compliance Officer

> "I cannot sign off on regulatory evidence with the current Trader Agreement
> model. An `Int` on `User` says 'this user clicked something once' — it
> doesn't tell me **what document they accepted, when, from which IP, with
> which user-agent, and what the document's hash was.** When a regulator
> demands proof of consent, I have nothing to give them. The constitution's M2
> spec — `TraderAgreementAcceptance` with `agreementHash`, `acceptedAt`,
> `acceptedIp`, `acceptedUserAgent`, unique `(tenantId, userId, version)` — is
> the minimum for FCA/CySEC/ASIC defensibility. **Verdict: BLOCKED FOR TRADING
> RELEASE until M2 dedicated model + Client accept flow + audit row land.**
> Money flow audit (M6) is now adequate. KYC/AML gating in deposit/withdrawal
> is already enforced by `KYC_TIER_LIMITS` — that part is fine."

### 🟢 FM — Staff Platform Engineer

> "Edge middleware design is sound — 1.5s timeout, 30s in-memory cache,
> fail-open on transient API errors. `/api/host-info` is unauthenticated by
> design and only leaks what's already publicly discoverable. Type-check is
> clean across all four workspaces. **Two infra concerns:**
> (1) The in-memory cache in middleware doesn't survive serverless cold
> starts — fine for soft latency, but means every cold pod re-fetches.
> Acceptable for now; revisit at scale. (2) `rate-limit.ts` uses an in-memory
> Map — confirmed unsuitable for multi-instance production. Swap for Redis
> when traffic crosses 5 RPS sustained. **Verdict: APPROVED for STAGING.
> Production-grade requires Redis-backed rate-limit + Prisma migration
> rehearsal on a clone.**"

### 🔴 Sara — Head of Trader QA

> "I walked the journey: register → KYC → open trade → close trade →
> withdraw. **Three real-trader breakages:**
> (1) When a trader hits STALE_QUOTE they see a server error code with no
> recovery action ('refresh and retry'). On a real terminal they need a
> visible feed indicator before clicking Buy.
> (2) The withdrawal page commits on a single click. A retail trader will
> withdraw to the wrong wallet at least once a month.
> (3) Mobile is a non-starter today. Half of retail trading volume is
> phone-based. We cannot launch.
> Also: trader agreement modal doesn't exist, so the first time my client
> hits the trade gate they'll see `GATE_AGREEMENT_REQUIRED` and have nowhere
> to click. **Verdict: NOT READY for retail. APPROVED for internal/desktop
> dogfood only.**"

---

## Combined verdict

| Audience | Verdict |
|---|---|
| Internal dogfood (desktop, dev team) | **APPROVED** — current bundle is safe |
| Staging environment (managed broker testers, desktop) | **CONDITIONAL** — needs Trader Agreement model (M2) + withdrawal confirm (M6) + rate limit (M17) |
| Retail trading release | **BLOCKED FOR TRADING RELEASE** — M2, M5 UI, M6, M7, and lot/group schema (M4 migration) all required |

---

## Recommended next surgical batch (Phase 2)

Ordered by risk-weighted ROI. Each item is **schema-aware and tested against existing helpers**.

### Phase 2A — Same-day surgical (≤4 hours total)

| # | Module | Patch | Why now |
|---|---|---|---|
| **07** | M17 | Wire `tradeOpenLimiter` (10/min per `userId+accountId`) into `POST /api/trades` using existing `rate-limit.ts` lib | Cheap, prevents bot-bursts; constitution P1 |
| **08** | M11 | Add `ENABLE_AI_RISK_CONSOLE` env flag + "Advisory · read-only" banner; assert no write actions | Constitution P2, low risk — page is already read-only |
| **09** | M5-client | Add `<FeedStatusPill />` component to client terminal trading layout, polls `/api/feed-providers/.../health` every 5s | Closes Sara's #1 trader complaint; pure UI |
| **10** | M6-client | Add withdrawal confirmation modal that echoes amount + currency + destination + fee; require explicit "I confirm" check | Closes Sara's #2; eliminates fat-finger |

### Phase 2B — One-day migration sprint (≈6 hours)

| # | Module | Patch | Why |
|---|---|---|---|
| **11** | **M2** | Schema migration: new `TraderAgreementAcceptance` model with `(tenantId, userId, version)` unique; `/api/trader-agreement/{current,status,accept}` routes; InfraOS version publisher; Broker Admin status column; Client Terminal accept modal | ZS hard-blocker for regulatory release |
| **12** | M4-schema | Schema migration: add `minLot/maxLot/lotStep/swapLong/swapShort` to `SymbolMaster`; `maxLot/allowedOrderTypes` to `AccountGroup`; rewire patch 04 to enforce them | AJ hard-blocker, unlocks lot/order-type gates |

### Phase 2C — Multi-day (separate sprint after Phase 2B lands)

| # | Module | Effort |
|---|---|---|
| 13 | **M7** mobile responsive + PWA manifest | 4–6 days, design-led |
| 14 | M12 branding version history | 2 days |
| 15 | M13 2-sign DB-level uniqueness | 1.5 days |
| 16 | M15 cross-currency P&L tests | 1 day |
| 17 | M16 nightly swap job (or explicit "swap disabled" label) | 2 days |
| 18 | M18 API-exists-no-UI sweep | 2 days |

---

## Sign-offs

- **AJ:** "Phase 2A — green light. Phase 2B — green light *after* I see the migration on a database clone."
- **GS:** "Phase 2A — green light. Phase 2B trader-agreement Client modal — I want to review the copy myself before it lands."
- **ZS:** "I will not lift my block until Phase 2B-M2 lands. Phase 2A is fine to ship to internal."
- **FM:** "Phase 2A — green light. Reminder: rate-limit must move to Redis before retail."
- **Sara:** "Phase 2A — green light, especially M5/M6. Reserves right to retest after M7 mobile lands."

**Combined recommendation:** Hold further implementation **until the user explicitly authorises Phase 2A**. Do not touch Phase 2C without a follow-up plan-and-design pass.
