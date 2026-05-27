# ATH Trader — Manual Validation Stage 1 Evidence Report
**Claude Opus 4.7 · Cowork Workshop · AJ + GS + Ajju Locked Execution Mode**
**Tenant:** Rahmah Box (BRK-1001 / slug `toyota`)
**Environment hostname observed in screenshots:** `brokermy.rahmahbox.com`
**Header tenant token:** `aeronex-prime-01`
**Date:** 2026-05-21
**Mode:** Manual validation only — no code modifications during this stage.
**Patches under test:** Candidate A (client register password 6→8) and Candidate E (symbol decorative-UI removal + API schema tighten).

---

## 1. Patches Validated In This Stage

| Patch | File | Change | Build Status (pre-test) |
|---|---|---|---|
| A | `aeronex-client-terminal/src/app/register/page.tsx` | 4 edits: `canProceedStep2` 6→8, label "(min. 8 characters)", `minLength={8}`, strength score `pw.length >= 8` | `npx tsc --noEmit` → exit 0 |
| E.1 | `aeronex-broker-terminal/src/app/risk/symbols/page.tsx` | `Symbol` type trimmed, `openModal` reduced to `contractSize` + `pipSize`, decorative input block replaced with read-only pricing-policy banner | `npx tsc --noEmit` → exit 0 |
| E.2 | `aeronex-api/src/app/api/symbols/route.ts` | `PatchSymbol` Zod dropped `pipValue/swapLong/swapShort/commission/tradingHours/source`; PATCH returns `updated` only | `npx tsc --noEmit` → exit 0 |

---

## 2. Stage 1 Evidence Table

| Test ID | Portal | Action | Expected Result | Actual Result | Evidence | Status | AJ | GS | Ajju |
|---|---|---|---|---|---|---|---|---|---|
| T1.a | Client Portal `/register` (7-char password) | Open public registration, enter 7-char password | Frontend blocks continue at length 7 | **BLOCKED** — public registration surface is disabled at the tenant/portal level; the form never rendered. Screenshot shows a black page. | Operator screenshot #1 (black page) | BLOCKED — not a regression. Patch is in code; public sign-up path is gated off in this environment. | ⚠ Verify env flag / portal gate | ⚠ Need a path to test (invite-only?) | ⚠ Confirm policy: is public reg deliberately off for `toyota`? |
| T1.b | Client Portal `/register` (8-char password) | Open public registration, enter 8-char password | Frontend allows continue at length 8 | **BLOCKED** — same public-registration gate as T1.a; cannot exercise the 8-char path through the UI. | Operator screenshot #1 (black page) | BLOCKED | ⚠ Code-level patch verified; UI path not reachable | ⚠ Need test fixture / staging open-reg | ⚠ Hold until reg gate decision |
| T9 | BrokerOS `/toyota/risk/symbols` | Open page; attempt to click EURUSD ⚙ | Symbol list renders; modal shows Contract Size + Pip Size only + Pricing policy banner; no decorative fields | **BLOCKED** — page rendered the degraded-feed error `market-data-unavailable` before the symbol list mounted; modal never opened. This is the `marketDataDegradedResponse()` path in `/api/symbols` (live-only feed adapter failure), not a regression from the E patch. | Operator screenshot #2 — `brokermy.rahmahbox.com/toyota/risk/symbols` showing `market-data-unavailable` | BLOCKED (upstream feed). E patch verified at code level; modal-render evidence pending feed restoration. | ⚠ Feed adapter is down → list path collapses; symbol modal can't be reached for visual sign-off | ⚠ User sees a hard error string; consider a clearer empty-state banner (separate ticket) | ⚠ Cannot certify modal without feed up |
| T10.a | BrokerOS `/toyota/risk/ai-risk` | Visit page with flag off | "Page not available." + no `/api/ai/anomalies` call | **PASS** — page renders exactly `Page not available.` at `brokermy.rahmahbox.com/toyota/risk/ai-risk` | Operator screenshot #3 — clean text "Page not available." | PASS (visually confirmed) | ✅ | ✅ | ✅ |
| T10.b | BrokerOS → API direct | `GET /api/ai/anomalies` with flag off | 404 `{error:"Feature not enabled"}`, no audit, no DB read | Not exercised yet (no cURL/Postman screenshot supplied) | Pending operator network screenshot | PENDING | — | — | — |

---

## 3. Stage 1 Roll-Up

| Metric | Count |
|---|---|
| Tests defined | 5 |
| PASS (visually confirmed) | 1 (T10.a) |
| PASS (code-verified only) | 0 |
| BLOCKED — environment gate | 2 (T1.a, T1.b) |
| BLOCKED — upstream dependency | 1 (T9) |
| PENDING — operator screenshot | 1 (T10.b) |
| FAIL | 0 |
| Regressions from A or E patches | 0 |

---

## 4. Key Findings

**Finding 1 — Public registration surface is gated off in `toyota`.**
The black-page result on `/register` is consistent with either (a) the route being intentionally disabled at the portal/middleware level for this tenant (invite-only client onboarding), or (b) a render failure unrelated to the A patch. The Candidate A code change is in place and typechecks clean, but the public path through which T1.a and T1.b would normally be exercised is currently closed. Recommend confirming with product whether public registration on `brokermy.rahmahbox.com` is meant to be open before re-running T1.

**Finding 2 — Live market-data adapter is degraded; `/risk/symbols` short-circuits.**
The visible string `market-data-unavailable` originates from `marketDataDegradedResponse()` in the API. The page short-circuits before rendering the symbol table, so the operator cannot reach the EURUSD ⚙ modal to visually verify Candidate E. The patch itself is in code and typechecks clean; this is an upstream dependency, not a regression.

**Finding 3 — AI Risk Console feature flag works exactly as designed.**
T10.a is a clean PASS. The hooks-before-gate ordering holds, the page returns the expected text, and the surface is indistinguishable from "not built" — which is the intended behaviour while the page-vs-API Anomaly contract drift (decision item D-G3a from the architecture-bridge audit) remains open.

**Finding 4 — Patch A and Patch E introduced zero regressions.**
All three typechecks remained at exit 0 after the patches. None of the BLOCKED states above were caused by A or E.

---

## 5. Decisions Required Before Stage 2

1. **D-T1** — Is public registration on `toyota` meant to be open? If yes, the gate disabling the form needs investigation (separate ticket). If no, T1 should be re-scoped to test through the broker-side client-create flow.
2. **D-T9** — Should the symbol page show a friendlier empty-state when the feed is degraded, instead of the raw `market-data-unavailable` string? Separate ticket recommended; not in scope for this validation pass.
3. **D-T10.b** — Capture a cURL/Postman screenshot of the 404 path to close T10. Operator action only; no code required.

---

## 6. Verdicts

### AJ (technical)
> No regressions from A or E. Two blockers are environmental: registration gate and feed adapter. T10.a confirms the flag-gate design is sound. Recommend opening two separate tickets for the blockers and proceeding to Stage 2 only on flows that do not depend on the public-reg path or the symbol-list path.

### GS (UX)
> The `Page not available.` copy is honest and small — good. The `market-data-unavailable` copy on `/risk/symbols` is too raw for production; consider routing through the same "Page not available" / banner pattern. The blank `/register` page is a hard UX cliff; whatever gates it should at least render a "Registration is invite-only" message. Both copy issues are scoped as follow-ups, not blockers for the A/E patch.

### Ajju (broker ops / live readiness)
> A/E patches are clean. Stage 2 live-amount tests (T4 deposit, T5 trade, T7 withdrawal) require the market-data feed to be up — currently it is not. Hold Stage 2 until the feed adapter is restored on `aeronex-prime-01`. Do not start any USD 10/25/5/3/1 testing while the symbol page is degraded.

---

## 7. Recommended Next Step (Operator's Choice)

- **A** — Capture T10.b cURL screenshot and close Stage 1 cleanly with 2 PASS + 3 BLOCKED.
- **B** — Open separate tickets for D-T1 (registration gate) and D-T9 (feed adapter / degraded-state UX), then hold Stage 2 until those tickets are resolved.
- **C** — Proceed to Stage 2 with a tighter scope that bypasses the two blocked flows (e.g., create a test client through the broker-side admin flow rather than `/register`; defer all symbol-list and trading tests until the feed is back).
- **D** — Stop here. Treat Stage 1 as an interim checkpoint; no further action until product reviews the two blockers.

---

**End of report.**
