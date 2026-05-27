# ATH Trader — Ticket Resolution Report
**Claude Opus 4.7 · Cowork Workshop · AJ + GS + Ajju Locked Execution Mode**
**Mode:** TICKET RESOLUTION — code investigation only, no patches applied.
**Tenant:** Rahmah Box (BRK-1001 / slug `toyota`)
**Header tenant token (observed):** `aeronex-prime-01`
**Date:** 2026-05-21
**Source-of-truth files inspected (read-only):**
- `aeronex-api/src/lib/market-data/service.ts`
- `aeronex-api/src/lib/market-data/runtime.ts`
- `aeronex-api/src/lib/market-data/response.ts`
- `aeronex-api/src/lib/market-data/binding-policy.ts`
- `aeronex-api/src/app/api/host-info/route.ts`
- `aeronex-api/src/app/api/symbols/route.ts`
- `aeronex-api/src/app/api/ai/anomalies/route.ts`
- `aeronex-broker-terminal/src/middleware.ts`
- `aeronex-broker-terminal/src/lib/api-client.ts`
- `aeronex-broker-terminal/src/app/risk/symbols/page.tsx`
- `aeronex-broker-terminal/src/app/risk/ai-risk/page.tsx`
- `aeronex-client-terminal/src/middleware.ts`
- `aeronex-client-terminal/src/app/register/page.tsx`

No file was modified. Stage 2 live-amount testing remains held.

---

## 1. Ticket 2 — Feed Investigation (ATH-FEED-002, P0)

### Error chain (traced top-down)

```
BrokerOS /risk/symbols
  └─► GET /api/symbols (broker realm, tenant=toyota)
        └─► getCanonicalQuotes({ symbols:null, tenantId })           service.ts:22
              └─► resolveConfiguredMarketDataRuntime({ allowFallback:false })  runtime.ts:242
                    └─► loadConfiguredProvider({ tenantId })          runtime.ts:204
                          └─► resolveTenantFeedBinding(tenantId, "PROD")     binding-policy.ts:63
                                └─► prisma.tenantFeedBinding.findFirst(...)
                                └─► fallback: prisma.feedProvider.findFirst({enabled, state})
                    ─► throws ProviderNotAllowedInProdError with reason ∈
                       { "no-binding" | "credential-missing"
                       | "non-twelve-provider" | "simulated-fallback-blocked" }
                       OR a generic upstream HTTP error
              └─► route.ts catches and returns marketDataDegradedResponse(error)
                    └─► HTTP 503, body { error:"market-data-unavailable", reason, providerKey, message },
                        headers X-Provider-Provenance=degraded, X-Provider-Key, X-Provider-Reason
ApiError.message = body.error = "market-data-unavailable"
Page renders {err} raw at risk/symbols/page.tsx:79 → "market-data-unavailable"
```

The visible string is correct behaviour of the production live-only lockdown (`v1.1.0`). Synthetic fallback is deliberately blocked. **The page is honest that the feed is down; what we don't know without operator-side inspection is _why_.**

### Checks (server-side investigation must run live; this report tells the operator exactly what to read)

| Check | Result | Evidence | Root Cause Candidate | Patch Required? | Risk |
|---|---|---|---|---|---|
| 1. Tenant feed binding for `aeronex-prime-01` exists | UNKNOWN | DB query needed: `SELECT * FROM "TenantFeedBinding" WHERE "tenantId" = '<toyota-id>' AND environment='PROD';` | If empty → `no-binding` | Config, not code | LOW (config-only) |
| 2. Active provider name on binding | UNKNOWN | Same query, `providerId` → `SELECT name, providerKey FROM "FeedProvider" WHERE id = …` | If providerKey ∉ allowed list → `non-twelve-provider` | Config | LOW |
| 3. Provider state | UNKNOWN | `SELECT enabled, state FROM "FeedProvider" WHERE id = …` (states allowed: RUNNING, DEGRADED, UNKNOWN) | If `enabled=false` or `state` ∉ allowed → provider not usable | Config | LOW |
| 4. Credential resolution | UNKNOWN | Inspect provider row: `credentialRef`, `credentialSecret`. If both null → `credential-missing` | Most likely root cause if binding exists but is "down" | Config (paste API key in InfraOS → Feed Bridge, or set the env/file ref) | LOW |
| 5. API logs — typed errors | UNKNOWN | Vercel function logs (last 1h) — grep for `ProviderNotAllowedInProdError`, `reason=no-binding`, `reason=credential-missing`, `reason=simulated-fallback-blocked`, `reason=non-twelve-provider` | Tells you which branch fires | Read-only | NONE |
| 6. API logs — upstream HTTP | UNKNOWN | grep for `TwelveData`, `429`, `401`, `403`, `5xx`, `ETIMEDOUT`, `ENOTFOUND` | If 401/403 → revoked/wrong key. If 429 → rate-limited. If 5xx/network → provider outage | Read-only | NONE |
| 7. `GET /api/quotes` affected? | UNKNOWN | `curl https://api-host/api/quotes \| jq` with broker session | Same code path; if also 503 with `X-Provider-Reason: …` → environment-wide feed issue | Read-only | NONE |
| 8. `GET /api/ohlc` affected? | UNKNOWN | Same; same path → confirms it's not symbol-specific | Read-only | NONE |
| 9. Client Terminal `/trade` affected? | UNKNOWN | Visit `app.rahmahbox.com/trade` (or whatever the client host is) | Same root cause if affected | NONE |
| 10. Symbol page render layer | OK | `risk/symbols/page.tsx:37` sets `err = e.message`; `:79` renders `{err}`. The page is innocent — it correctly surfaces the 503 message verbatim. | Not a UI bug | n/a — Ticket 3 covers the empty-state copy | n/a |

### Decision tree for the operator

The `X-Provider-Reason` response header tells you the root cause in one fetch:

| `X-Provider-Reason` value | Root cause | Fix (config-only) |
|---|---|---|
| `no-binding` | No `TenantFeedBinding` row for `toyota` in PROD | InfraOS → Feeds → bind a FeedProvider for tenant `toyota` (env=PROD) |
| `credential-missing` | Binding exists but neither `credentialSecret` (encrypted) nor `credentialRef` (env/file) resolves a value | InfraOS → Feeds → paste the API key, OR set the `env:`/`file://`/`secret://env/` pointer |
| `non-twelve-provider` | Bound provider's `providerKey` is not in the prod allowlist (`isProviderAllowedInProd`) | InfraOS → Feeds → switch the binding to a permitted provider (Twelve Data, or MT5 Connector when its switch is ON) |
| `simulated-fallback-blocked` | Provider is non-functional and prod is rejecting the internal-simulated substitution | One of: re-enable the bound provider, fix its credential, switch binding to an allowed provider |
| `upstream-error` (and `reason` absent) | Twelve Data (or whichever adapter) threw a non-typed error during the upstream call | Inspect Vercel logs for the actual provider exception; likely 401 (bad key), 429 (rate-limit), or 5xx (provider outage) |

### Patch proposal table

| Proposed Fix | Files | Why Safe | Risk | Confirmation Needed |
|---|---|---|---|---|
| **None — config-only resolution** | No source files | The error chain is working as designed. Production refuses synthetic data; the cure is to bind a working provider with a valid credential in InfraOS, not to change code. | Zero — operator action only | n/a |
| (Conditional) Add a defensive log breadcrumb in `/api/symbols` catch | `aeronex-api/src/app/api/symbols/route.ts` | Would log `error.reason` / upstream HTTP code so future incidents read directly from logs | LOW | YES — only if approved after operator confirms logs are insufficient |
| (Conditional) UI parity for header `X-Provider-Reason` on the broker symbols page | `aeronex-broker-terminal/src/app/risk/symbols/page.tsx` + `api-client.ts` | Would expose `reason` to the page so it can render "Provider not bound" / "Credential missing" instead of the raw error string | LOW–MED | YES — part of Ticket 3 if approved |

### Acceptance criteria (unchanged from your spec)

1. `GET /api/symbols` returns populated symbol list.
2. `/toyota/risk/symbols` renders symbol table.
3. EURUSD ⚙ modal opens.
4. Modal shows only Contract Size + Pip Size.
5. Pricing policy banner visible.
6. No fake pricing fields return.
7. No console errors.

### Ticket 2 verdict

**No source patch required.** The fix is operator-side configuration in InfraOS → Feeds for tenant `aeronex-prime-01` (PROD). Operator must read `X-Provider-Reason` from `GET /api/symbols`, then apply the matching cure from the decision tree above. Code is behaving exactly as the v1.1.0 live-only lockdown intends.

---

## 2. Ticket 1 — Registration Investigation (ATH-REG-001)

### What the screenshot actually shows

The two readable screenshots (T9 and T10) both display URLs at **`brokermy.rahmahbox.com/...`** — i.e. the **broker** host. The first screenshot (labelled T1.a and T1.b) is fully black with no visible URL bar. The most parsimonious explanation is that the operator attempted `/register` from the same **broker** host, which is exactly where the broker terminal middleware will reject it.

### Code-side findings

| Check | Result | Evidence | Root Cause Candidate | Recommended Decision |
|---|---|---|---|---|
| 1. Client Portal `/register` page guard | **No internal gate** — the page is fully functional, no feature flag, no tenant flag | `aeronex-client-terminal/src/app/register/page.tsx` lines 1–399. Form renders unconditionally; only validation gates are length / confirm-match / agreeTerms. | If reached, the page renders | Not a page bug |
| 2. Client Portal middleware host enforcement | **Hard 404 if host does not resolve to `portalKind === "CLIENT_PORTAL"`** | `aeronex-client-terminal/src/middleware.ts` lines 98–103: `if (!resolved \|\| portalKind !== "CLIENT_PORTAL") return new NextResponse("Not Found", { status: 404 });` | Wrong host → 404 | **Operator likely tested on the broker host** |
| 3. Broker Terminal middleware path enforcement | **Hard 404 if path does not begin with `/{slug}/`** (when slug is configured) | `aeronex-broker-terminal/src/middleware.ts` lines 1–80 plus the path-slug enforcement below | `/register` on broker host → 404 | Same root cause |
| 4. Any `publicRegistrationEnabled` flag? | **Not found** | Grep across all repos for `publicRegistration\|registrationEnabled\|allowRegistration\|signupEnabled\|REGISTRATION_DISABLED` returns no hits | There is no tenant-level "registration off" flag in code today | Confirms registration is not deliberately gated by tenant config |
| 5. Search visible in screenshots | Screenshot URL bars in T9 and T10 both show `brokermy.rahmahbox.com` — the broker host. T1 screenshot has no visible URL bar but consistency suggests the same host was used. | Visual evidence | **Strong likelihood the operator tested `/register` on `brokermy.rahmahbox.com`** instead of the client portal host | Re-test on the correct client host |
| 6. host-info endpoint behaviour | `/api/host-info?host=brokermy.rahmahbox.com` returns `portalKind: "BROKER_PORTAL"` (or similar). Client middleware will then 404 the request because it requires `CLIENT_PORTAL`. | `aeronex-api/src/app/api/host-info/route.ts` + `resolveTenantFromHost()` | Confirms the 404 path | Operator action |

### Decision options (per your spec)

| Option | Recommendation | Why |
|---|---|---|
| **A. Open public registration for `toyota`** | Not needed in code. Registration is already open in code for any host that resolves as a CLIENT_PORTAL. | Code already supports it. The "blank/black" page is a host-routing artefact, not a registration-disablement artefact. |
| **B. Keep invite-only and render a clear empty-state** | Not needed in code today. There is no tenant-level "registration off" flag to gate on. If product decides invite-only is the policy, the empty-state would be a new feature (out of scope for this ticket per rule 1). | Confirm policy with product before adding any new flag. |
| **C. Treat as render bug and fix route** | Not warranted by code inspection. The `/register` page renders unconditionally; the wrapper middleware is doing exactly what its spec says (host-info gate). | No render bug. |
| **D. (Recommended)** Re-run T1.a and T1.b on the **client portal host** (e.g. `app.rahmahbox.com/register` or the equivalent CLIENT_PORTAL host for `toyota`) | Closes the test without code changes | Validates that the patch A 6→8 tighten works through the real client-portal surface |

### Patch proposal

| Proposed Fix | Files | Why Safe | Risk | Confirmation Needed |
|---|---|---|---|---|
| **None** | No source files | Code is correct as-is. The screenshot was almost certainly captured from the broker host where `/register` is not a routed page. | Zero | n/a |

### Ticket 1 verdict

**No code patch.** Recommend re-running T1.a and T1.b on the client portal host. If product later decides to add a tenant-level "public registration disabled" policy, treat that as a new feature ticket with its own spec, schema migration (`Tenant.publicRegistrationEnabled` boolean), and empty-state UX — out of scope for this audit.

---

## 3. Ticket 3 — UX Empty-State Proposal (ATH-UX-003, P2)

### Exact site of the raw string

| Surface | Current Raw Error | Component/File | Proposed Copy | Patch Safe? |
|---|---|---|---|---|
| BrokerOS `/{slug}/risk/symbols` (the page in screenshot #2) | `market-data-unavailable` rendered raw in red text | `aeronex-broker-terminal/src/app/risk/symbols/page.tsx` line 79: `if (err) return <div className="p-4 text-bad">{err}</div>;` | "**Live market data is currently unavailable.** The symbol list will refresh once the feed is restored." + (optional muted line: `Provider: <X-Provider-Key> · reason: <X-Provider-Reason>`) | YES — single page, single render branch. UI-only, no API touched, no behaviour change. Default-on for the existing 503 case, no flag needed. |
| BrokerOS — any other quote-dependent page | Likely same pattern (catch sets `err = e.message`, renders raw) | Needs grep audit for `setErr` + `ApiError.message` pattern across `/aeronex-broker-terminal/src/app/**` before generalising | Use the same banner pattern + technical reason line | YES per-surface if scoped — recommend page-by-page rollout, not a global wrapper |
| Client Terminal `/trade` (if affected) | UNKNOWN — not inspected in this pass | `aeronex-client-terminal/src/app/trade/**` | Same banner | YES once located |

### Constraints honoured (per your spec)

- Does NOT change API response — `marketDataDegradedResponse()` continues to return the same 503 JSON + headers.
- Does NOT change feed behaviour.
- Does NOT hide the true error from logs — server logs unchanged; the muted technical line in the UI mirrors response headers that are already public to the operator's browser DevTools.
- Provides the friendly copy you specified.
- Keeps technical detail available in small muted text (`X-Provider-Key`, `X-Provider-Reason`).

### Proposed patch (NOT applied)

| Proposed Fix | Files | Why Safe | Risk | Confirmation Needed |
|---|---|---|---|---|
| Detect `err === "market-data-unavailable"` (or `ApiError.status === 503` with that body) in `risk/symbols/page.tsx` and render the friendly banner instead of raw `{err}`. Optionally surface `reason` from the response body if `api-client` is taught to pass it through. | `aeronex-broker-terminal/src/app/risk/symbols/page.tsx` (~10 line change in the err-branch render). Optional: a small additional field on `ApiError` to carry `body.reason`. | UI-only. Isolated to a single page. No API change. Default-rendered for the existing 503 condition; no behaviour regression in the happy path. | LOW | YES — approval required before patching, per your rule. |

### Ticket 3 verdict

**Ready to patch on your approval.** Single file, ~10-line UI change. No API, schema, or behaviour change. Awaiting "apply T3" before any edit.

---

## 4. Ticket 4 — AI Risk API Evidence (ATH-AUDIT-004, T10.b)

This is operator action only — no code is required. Recipe below; capture the output and attach as Stage 1 evidence.

### Reproduction recipe (cURL, copy-paste ready)

```bash
# Replace <API_HOST> with your aeronex-api host (e.g. api.rahmahbox.com)
# Replace <SESSION_COOKIE> with a valid BROKER_READ or BROKER_RISK session cookie
# Confirm in your env that ENABLE_AI_RISK_CONSOLE is unset OR set to anything other than "true"

curl -i \
  -H "Cookie: <SESSION_COOKIE>" \
  -H "Accept: application/json" \
  "https://<API_HOST>/api/ai/anomalies?window=24h"
```

### Expected output

```
HTTP/2 404
content-type: application/json; charset=utf-8

{"error":"Feature not enabled"}
```

### Result table (to be filled by operator)

| Test | Expected | Actual | Evidence | Status |
|---|---|---|---|---|
| T10.b — GET `/api/ai/anomalies` with `ENABLE_AI_RISK_CONSOLE` not `"true"` | HTTP 404; body `{"error":"Feature not enabled"}`; no audit row; no DB read | (paste cURL output here) | (operator screenshot of terminal or Postman) | PENDING |

### Server-side verification of "no audit row, no DB read"

The route `aeronex-api/src/app/api/ai/anomalies/route.ts` performs the flag check on line 36–38, **before** the `await audit(...)` call on line 42 and **before** any `prisma.auditEntry.findMany(...)` on line 62. The early return at line 38 guarantees no audit row is created and no Postgres read happens for the blocked case. Optional operator verification: query `AuditEntry` for the actor's `userId` in a 5-minute window around the test — there should be NO row with `action = "AI risk console viewed"`.

### Ticket 4 verdict

**No code action.** Awaiting operator-supplied cURL/Postman screenshot to flip T10.b from PENDING to PASS.

---

## 5. Blockers Remaining

| ID | Blocker | Type | Owner | Status |
|---|---|---|---|---|
| ATH-FEED-002 | Live feed (Twelve Data / bound provider) is not serving quotes for tenant `aeronex-prime-01` | **P0 — Config / Infra** | InfraOS admin (binding + credential) + AJ (read logs for provider HTTP status) | **OPEN — blocks Stage 2 live-amount tests** |
| ATH-REG-001 | Stage 1 T1.a / T1.b not validated through the UI | **P1 — Operator action** (likely tested on wrong host) | Operator | OPEN — re-test on client portal host |
| ATH-UX-003 | Raw `market-data-unavailable` string surfaces to operator | **P2 — UX polish** | GS + AJ | OPEN — ready to patch on approval |
| ATH-AUDIT-004 | T10.b evidence not yet captured | **P3 — Evidence** | Operator | OPEN — cURL recipe supplied above |
| Stage 2 (live-amount tests T4–T8 + T11) | Held until ATH-FEED-002 is resolved | — | Ajju | **HELD** |

---

## 6. Recommendation

**Recommended sequencing:**

1. **Resolve ATH-FEED-002 first (config-only, no code).**
   - Operator: hit `GET /api/symbols` with broker session; capture response headers, especially `X-Provider-Reason`.
   - Apply the matching cure from the decision tree in §1 in InfraOS → Feeds for tenant `toyota` / `aeronex-prime-01` (PROD).
   - Confirm `GET /api/symbols` returns 200 with a populated array.
   - This unblocks T9 (symbol modal visual confirmation) **and** Stage 2 (live-amount tests).

2. **Re-test T1.a / T1.b on the client portal host (operator action).**
   - Navigate to the CLIENT_PORTAL host for `toyota` (not `brokermy.rahmahbox.com`).
   - Reproduce 7-char block (expected: continue disabled) and 8-char allow (expected: continue enabled, registration succeeds).
   - Capture two clean screenshots, attach to Stage 1 report.

3. **Capture T10.b evidence (operator action).**
   - Run the cURL recipe in §4.
   - Attach the response screenshot to Stage 1 report.

4. **Decide ATH-UX-003 (your approval required before any code change).**
   - If approved: I apply the ~10-line UI patch to `risk/symbols/page.tsx` to render the friendly empty-state banner whenever the 503 `market-data-unavailable` body is returned.
   - If deferred: leave as-is; the raw string surfaces only during degraded-feed conditions and is technically correct.

**Hold:** Stage 2 live-amount tests remain HELD until ATH-FEED-002 is closed and T9 visually passes.

**Patch proposals queued (none applied):**

| Patch | Awaiting | Risk |
|---|---|---|
| T3 banner — `risk/symbols/page.tsx` | Your approval | LOW |
| (Conditional) `X-Provider-Reason` log breadcrumb — `/api/symbols/route.ts` | Your approval AND a finding that current logs don't expose the typed reason | LOW |

No live-money writes. No InfraOS direct money routes. No pricing engine. No Prisma schema changes. No new components.

---

**End of report.**
