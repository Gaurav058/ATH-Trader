# ATH Trader — Follow-Up Tickets From Stage 1 Manual Validation
**Date:** 2026-05-21
**Origin:** Stage 1 manual validation evidence (`ATH-Trader-Manual-Validation-Stage1-2026-05-21.md`)
**Tenant:** Rahmah Box (BRK-1001 / slug `toyota`)
**Scope:** Two BLOCKED tests in Stage 1 require separate work-streams before Stage 2 can run.

---

## Ticket 1 — `toyota` public `/register` returns a blank page

| Field | Value |
|---|---|
| ID | ATH-REG-001 |
| Priority | P1 |
| Type | Investigation → Decision → Fix |
| Surface | Client Portal — `/register` on `brokermy.rahmahbox.com` (or equivalent client host for `toyota`) |
| Reproducer | 1. Navigate to the client portal `/register` route for `toyota`. 2. Observe the page is fully blank/black; the multi-step registration form does not render. |
| Expected | Either (a) the multi-step registration form renders so a prospective trader can self-onboard, OR (b) a clear "Registration is invite-only — please contact your broker" empty-state is shown. |
| Actual | Black/empty page with no visible content and no error copy. |
| Likely cause (to confirm) | Either a tenant-level "public registration disabled" flag is blocking render without a fallback empty-state, or a route-level guard fails silently. Both root causes need to be ruled out before code changes. |
| Owner | AJ (investigate root cause), Ajju (confirm product policy) |
| Acceptance | Stage 1 test T1.a (7-char block) and T1.b (8-char allow) can be exercised end-to-end OR there is a documented decision that public registration on `toyota` is intentionally closed and an empty-state is rendered instead. |
| Out of scope | Pricing engine, schema changes, password rule itself (already correct in code at min 8). |

### Decision needed before code work

| Option | Outcome | Risk |
|---|---|---|
| Open public registration on `toyota` | Stage 1 T1 can be re-run; standard onboarding flow available | Tenant policy may not allow open sign-up |
| Keep invite-only; render empty-state | Honest UX, no Stage 1 re-run via `/register` (re-scope T1 via broker-create flow) | None |

---

## Ticket 2 — `/toyota/risk/symbols` short-circuits to `market-data-unavailable`

| Field | Value |
|---|---|
| ID | ATH-FEED-002 |
| Priority | P0 (blocks Stage 2 live-amount tests) |
| Type | Infrastructure → Provider adapter |
| Surface | BrokerOS — `/toyota/risk/symbols` (and any other surface depending on `GET /api/symbols`) |
| Reproducer | 1. Log in as broker admin/risk on `brokermy.rahmahbox.com/toyota`. 2. Navigate to Risk & Monitoring → Symbols. 3. Observe the red `market-data-unavailable` string; symbol table does not render. |
| Expected | Symbol table populated with feed-canonical instruments; EURUSD ⚙ modal opens, showing Contract Size + Pip Size editors and the read-only Pricing Policy banner from Candidate E. |
| Actual | `marketDataDegradedResponse()` returned by `/api/symbols`; symbol list collapses, modal cannot be reached. |
| Likely cause (to confirm) | The active feed provider adapter for tenant binding `aeronex-prime-01` is failing live: expired credentials, upstream HTTP error, or `ProviderNotAllowedInProdError`. Provider, binding, and adapter health all need inspection. |
| Owner | AJ (provider adapter), InfraOS admin (feed binding + credentials) |
| Acceptance | `GET /api/symbols` returns a populated symbol list for `aeronex-prime-01`. `/toyota/risk/symbols` renders the table. EURUSD ⚙ modal opens to confirm Candidate E visually (Contract Size + Pip Size only, pricing banner). |
| Out of scope | Adding a fallback "stale cache" code path; UX of the degraded message (see Ticket 3); any change to the symbols PATCH route (already tightened by Candidate E). |

### Investigation checklist (operator-side, no code)

1. InfraOS → Feeds → confirm provider binding for `aeronex-prime-01` is `BOUND` and `HEALTHY`.
2. InfraOS → Feeds → check credential status (expired, revoked, rotated?).
3. API logs → search for `ProviderNotAllowedInProdError` in the last hour.
4. API logs → search for the most recent upstream provider HTTP status code.
5. Confirm that other surfaces depending on quotes (e.g. `/trade`, watchlists) are also affected — if yes, this is environment-wide, not page-local.

---

## Ticket 3 — UX of `market-data-unavailable` empty state

| Field | Value |
|---|---|
| ID | ATH-UX-003 |
| Priority | P2 |
| Type | UX polish |
| Surface | `/risk/symbols`, `/trade`, any quote-dependent surface |
| Issue | The string `market-data-unavailable` is a raw machine-readable error code, not a user-facing message. Operators see it as a hard error rather than a degraded state. |
| Expected | Replace with a polite empty-state matching the existing pattern (e.g. the "Page not available." pattern used on `/risk/ai-risk`): a small text block like "Live market data is currently unavailable. The symbol list will refresh automatically once the feed is restored." |
| Owner | GS (UX copy + pattern), AJ (wire-up) |
| Acceptance | Same degraded-feed condition shows the new empty-state on all quote-dependent surfaces with consistent copy and tone. |
| Out of scope | Changing the underlying degraded-feed response itself; this is purely the client render. |
| Dependency | Independent of Tickets 1 and 2. Can be done at any time. |

---

## Ticket 4 — Capture T10.b evidence (operator only, no code)

| Field | Value |
|---|---|
| ID | ATH-AUDIT-004 |
| Priority | P3 |
| Type | Evidence capture |
| Surface | `GET /api/ai/anomalies` direct (cURL/Postman) |
| Action | With a valid BROKER_READ session and `ENABLE_AI_RISK_CONSOLE` unset/false in the API environment, hit `GET /api/ai/anomalies` and capture the 404 response. |
| Expected | HTTP 404, body `{"error":"Feature not enabled"}`. No `audit()` row created. No DB read. |
| Owner | Operator (Ajju or Stage-1 tester) |
| Acceptance | Network screenshot attached to Stage 1 validation report; T10.b moves PENDING → PASS. |

---

## Cross-Cutting Note

None of these tickets touch the Candidate A or Candidate E patches. Both patches are in code, typecheck clean, and have not introduced regressions. The Stage 1 BLOCKED results are environmental (Tickets 1 and 2) or UX polish (Ticket 3) or pending evidence capture (Ticket 4).

---

## Sequencing Recommendation

1. **Block Stage 2** until Ticket 2 (feed adapter) is resolved — live-amount trades cannot run without quotes.
2. **Decide Ticket 1** in parallel; this is a product policy call as much as a code call.
3. **Capture Ticket 4** at any time; it is purely operator action.
4. **Ticket 3** can be slotted into the next UX polish sprint and does not block Stage 2.

---

**End of follow-up tickets brief.**
