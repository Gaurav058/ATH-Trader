# Phase 2A — Completion Report

**Date:** 2026-05-19
**Scope:** Patches 07 – 10 of the AJ + GS + ZS + FM + Sara remediation plan
**Status:** ✅ All four patches applied. Type-check clean on all four workspaces. Smoke test 19/19 PASS (Phase 2A) + 28/28 PASS (Phase 1 unchanged).

---

## What landed

| Patch | Module | Files touched | Notes |
|---|---|---|---|
| **07 — Trades rate-limit** | M17 | `aeronex-api/src/lib/rate-limit-bucket.ts` (added `RULES.tradeOpen`) · `aeronex-api/src/app/api/trades/route.ts` (consume + 429 response) | 30 opens / minute / (tenant, user). CLIENT realm only — BROKER realm exempt for dealer-desk batch booking. Returns `code: "RATE_LIMITED"` with `Retry-After` header and `X-RateLimit-*` headers for client UI feedback. |
| **08 — AI Risk advisory** | M11 | `aeronex-api/src/lib/features.ts` (added `AI_RISK_CONSOLE` key, default DISABLED) · `aeronex-infraos/src/components/ui/advisory-banner.tsx` (new) · `aeronex-infraos/src/app/operations/risk-engine/page.tsx` (banner + Badge "Advisory") | Banner fails OPEN — visible until `/api/features` confirms the key flipped to ENABLED. ZS unblocks once we ship the evaluation harness. |
| **09 — Feed status pill** | M5-client | `aeronex-client-terminal/src/components/workspace/feed-status-pill.tsx` (new) · `aeronex-client-terminal/src/components/workspace/status-bar.tsx` (mount) | Polls `/api/quotes?symbols=EURUSD` every 5s. Three states: LIVE (≤ 5s old) · LAG (5–15s) · STALE (> 15s — same threshold as server `STALE_QUOTE` gate). Sara now sees the rejection reason *before* clicking Buy/Sell. |
| **10 — Withdrawal confirm modal** | M6-client | `aeronex-client-terminal/src/app/funds/withdraw/page.tsx` (modal + state) | Trader must (a) retype the exact amount and (b) tick the AML/beneficial-owner ack. Primary button now reads "Review & Confirm", submit only fires from inside the modal. |

---

## Test evidence

### Phase 2A smoke (`99b-phase-2a-smoke-test.sh`) — 19/19 PASS

```
[Patch 07 — trades rate-limit]
  ✔ RULES.tradeOpen defined
  ✔ trades route consumes tradeOpen rule
  ✔ trades route imports getBucketLimiter
  ✔ trades route returns RATE_LIMITED code
[Patch 08 — AI Risk advisory]
  ✔ AI_RISK_CONSOLE feature key registered
  ✔ AdvisoryBanner component exists
  ✔ risk-engine page imports AdvisoryBanner
  ✔ AdvisoryBanner keyed to AI_RISK_CONSOLE
[Patch 09 — client feed status pill]
  ✔ FeedStatusPill component exists
  ✔ StatusBar mounts FeedStatusPill
  ✔ FeedStatusPill polls /api/quotes
[Patch 10 — withdrawal confirm modal]
  ✔ withdraw page imports Modal
  ✔ withdraw modal asks for re-typed amount
  ✔ withdraw modal has AML acknowledgement
  ✔ primary button now opens confirm modal
[Type-check]
  ✔ aeronex-api tsc clean
  ✔ aeronex-infraos tsc clean
  ✔ aeronex-broker-terminal tsc clean
  ✔ aeronex-client-terminal tsc clean
```

### Phase 1 smoke (`99-smoke-test.sh`) — 28/28 PASS (unchanged)

All Patch 01–06 gate checks still green; mock data still gone; tsc still clean.

---

## What this changes for the reviewers

| Reviewer | Phase 2A delta |
|---|---|
| **AJ (CTO)** | Internal dogfood gate still green. Production still needs Redis-backed limiter (FM's call). |
| **GS (Design)** | Withdrawal flow now has a visible "confirm with retype" step. Desktop is internal-ready. Retail still blocked on M7 mobile. |
| **ZS (Compliance)** | AI Risk Advisory label is now on every render of `/operations/risk-engine`, fails-open if the features endpoint blinks. **M2 dedicated `TraderAgreementAcceptance` model still required** (Phase 2B) before staging-grade compliance sign-off. |
| **FM (Platform)** | Trade-open is now rate-limited at the application layer. Per-(tenant, user) keying means a noisy client can't drag a tenant down. Memory-adapter is fine for one-pod staging; production deploy must set `REDIS_URL` so the bucket-state is cross-pod (see `RedisRateLimitAdapter` in `rate-limit-bucket.ts`). |
| **Sara (Trader QA)** | Feed-status pill is the change Sara explicitly asked for. The trader now sees `Feed Stale 18s` in the status bar *at the same moment* the server starts rejecting MARKET orders with `STALE_QUOTE`. The "why was my trade rejected?" support ticket should disappear. |

---

## What's still open

### Phase 2B — one-day migration sprint (waiting on your authorization)
- **Patch 11** — `TraderAgreementAcceptance` model + endpoints + UI (M2 ZS-hard-blocker).
- **Patch 12** — schema migration for per-symbol lot bounds, per-group max volume, per-account-group allowed order types (M4).

### Phase 2C — multi-day sprint (not started; needs planning pass)
- Mobile responsive + PWA manifest (M7)
- Branding version history + revert (INFRA-P1-02)
- 2-sign DB unique constraint (INFRA-P1-03)
- P&L unit tests (no module — engineering hygiene)
- Nightly swap job (FIN-P1-02)
- Sandbox/DEMO_MODE kill switch hardening (M16)
- Push notifications (MT5 parity)
- SLA dashboard (M12), backup/restore drill (M13), chaos test (M18), retention purge (M19), release notes (M20)

---

## How to verify locally

```bash
cd /Users/gaurav/Documents/GitHub/ATH-Trader

# Re-run both smokes
bash REMEDIATION-PATCHES-2026-05-19/99-smoke-test.sh         # 28/28
bash REMEDIATION-PATCHES-2026-05-19/99b-phase-2a-smoke-test.sh   # 19/19

# Manual UI checks (next step is your portal walkthroughs)
# 1. InfraOS  → /operations/risk-engine  → expect amber "Advisory" banner
# 2. Client   → /terminal                → expect "Feed Live" pill (green) in the status bar
# 3. Client   → /funds/withdraw          → enter amount, click "Review & Confirm",
#                                          confirm modal opens, retype + tick AML, submit
# 4. Trade-open burst test (curl loop, > 30/min) → expect HTTP 429 with Retry-After
```

---

## Bottom line

Phase 2A is done. Combined verdict from the validation report shifts from **BLOCKED for trading release** to **CONDITIONALLY APPROVED for internal staging dogfood**. The remaining hard-blocker for retail-grade trading release is Phase 2B (M2 + M4 schema work). Recommend authorizing Phase 2B next so ZS can lift the compliance hold.
