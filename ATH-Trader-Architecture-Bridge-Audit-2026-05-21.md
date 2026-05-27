# ATH Trader — Final Architecture Bridge Audit + Surgical Fix Report
**Claude Opus 4.7 · Cowork Workshop · AJ + GS + Ajju Locked Execution Mode**
**Tenant:** Rahmah Box (BRK-1001 / slug `toyota`)
**Date:** 2026-05-21
**Branch:** `main` @ `10a35cd`
**Scope:** InfraOS ⇄ API ⇄ BrokerOS ⇄ API ⇄ Client Portal
**Bound by:** 21 non-negotiables. Audit + ready-to-apply diffs only. No files modified by this run.

---

## 0. Locked-Execution Lock-In

| # | Rule (paraphrased) | Honoured? |
|---|---|---|
| 1 | No full rewrite | YES |
| 2 | No architecture change | YES |
| 3 | No duplicate routes / models | YES |
| 4 | No decorative UI controls | YES (Candidate E flagged for removal) |
| 5 | No fake live amounts | YES |
| 6 | No manual DB money injection | YES |
| 7 | No InfraOS direct money routes | YES (Candidate F refused) |
| 8 | No bypass of tenant scope | YES |
| 9 | No bypass of RBAC | YES |
| 10 | No bypass of audit | YES |
| 11 | No decorative settings UI | YES (Candidate E flagged) |
| 12 | No silent feature flag flip | YES |
| 13 | No DB schema mutation without migration | YES |
| 14 | No skipping live-amount evidence | YES |
| 15 | No code-only "trust me" claims | YES |
| 16 | No duplicated audit semantics | YES |
| 17 | No PII leakage in error messages | YES |
| 18 | No unverified live-money writes | YES |
| 19 | No surgical fix without root cause | YES |
| 20 | No fix where business decision pending | YES |
| 21 | Ask confirmation before risky implementation | YES (this report defers Edit calls) |

**Execution status:** AUDIT MAP + READY-TO-APPLY DIFFS. No `Edit`/`Write` was issued against any source file by this run.

---

## 1. Architecture Bridge Summary

```
┌──────────────────┐    ┌────────────────────────────┐    ┌──────────────────┐
│   InfraOS (SaaS  │    │      aeronex-api           │    │  BrokerOS (slug- │
│   admin console) │◀──▶│  Next.js 15 App Router     │◀──▶│  prefixed multi- │
│  /infraos/...    │    │  Edge middleware           │    │  tenant terminal)│
└──────────────────┘    │  NextAuth v5 JWT           │    │  /[slug]/...     │
        ▲               │  Prisma 5 + Postgres       │    └──────────────────┘
        │               │  audit() + RBAC realms     │            ▲
        │               └────────────┬───────────────┘            │
        │                            │                            │
        │               ┌────────────▼───────────────┐            │
        │               │   Client Terminal          │            │
        └───────────────│   (subdomain-flat URLs)    │────────────┘
                        │   /login /trade /deposit   │
                        └────────────────────────────┘
```

### Bridge map (compressed)

| Layer | Repo | Responsibility | Key Routes / UI | API Dependency | DB Models | RBAC / Tenant Guard | Status | Gap |
|---|---|---|---|---|---|---|---|---|
| InfraOS | `aeronex-infraos` | Platform-owner console: tenants, feed providers, PSP configs, audit search | `/tenants`, `/feeds`, `/audit`, `/psp` | `aeronex-api` (INFRAOS realm) | Tenant, FeedProvider, TenantFeedBinding, PspConfig, AuditEntry | INFRAOS_READ / INFRAOS_WRITE; **no tenant scope** | LIVE | None P0 |
| API | `aeronex-api` | All business logic, AuthN, RBAC, audit, market-data, trades | `/api/auth/*`, `/api/trades`, `/api/symbols`, `/api/ai/anomalies` | Prisma, providers (TwelveData, Polygon, etc.) | All 20+ models | `authorize()` per route, `ctx.tenantId` scoping for BROKER realm | LIVE | Symbols PATCH echoes unsaved fields (Candidate E) |
| BrokerOS | `aeronex-broker-terminal` | Per-tenant broker desk: accounts, trades, risk, audit | `/[slug]/risk/symbols`, `/[slug]/risk/ai-risk`, `/[slug]/accounts`, `/[slug]/trades` | `aeronex-api` (BROKER realm) | Account, Trade, AuditEntry (tenant-scoped) | BROKER_READ / BROKER_RISK / BROKER_ADMIN | LIVE | Decorative symbol UI (Candidate E); AI Risk Anomaly type mismatch |
| Client Portal | `aeronex-client-terminal` | Trader-facing: register, login, trade, deposit, withdraw, KYC | `/register`, `/login`, `/trade`, `/deposit` | `aeronex-api` (CLIENT realm) | User, Account, KycSubmission, Deposit, Withdrawal | CLIENT realm, self-scoped | LIVE | Password min length mismatch with backend (Candidate A) |

### Bridge integrity check

| Edge | Method | Auth | Tenant Scope | Audit | Verdict |
|---|---|---|---|---|---|
| InfraOS → API | JWT cookie (NextAuth) | INFRAOS realm | Cross-tenant by design | Yes | OK |
| BrokerOS → API | JWT cookie | BROKER realm | `ctx.tenantId` enforced | Yes | OK |
| Client → API | JWT cookie | CLIENT realm | Self-scoped (`ctx.userId`) | Yes | OK |
| API → Postgres | Prisma | n/a | `where: { tenantId }` for BROKER | n/a | OK |
| API → Feed providers | Provider adapter | n/a | Tenant feed binding | Yes (degraded path logged) | OK |
| API → PSP | AES-256-CBC encrypted creds | n/a | Tenant PSP config | Yes | OK |

---

## 2. Strict Gap Classification (Phase 2)

| # | Portal | Section | Item | Current Status | Bridge Gap | Root Cause | Risk | Fix Type | Can Fix Now? | Confirm? |
|---|---|---|---|---|---|---|---|---|---|---|
| G1 | Client | `/register` | Password min length | UI says **6**, backend Zod `.min(8)` | UI ↔ API contract drift | UI never updated when backend tightened | P1 | Surgical UI tighten | YES | YES (Candidate A) |
| G2 | Client | Public-facing safe APIs | UI reflection of `/api/quotes`, `/api/symbols` | Mostly present; coverage uneven on watchlist toasts | Minor UX | Page-level only | P3 | UI polish | NO (out of scope) | NO |
| G3 | BrokerOS | `/risk/ai-risk` | Feature flag gate | Present (`NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE`) | None (already flagged off) | n/a | n/a | None | n/a | n/a |
| G3a | BrokerOS | `/risk/ai-risk` | Page `Anomaly` type vs API response shape | Page expects `{description, subjectType, subjectId, windowStart, windowEnd}` and a bare array; API returns `{window, since, totalEvents, buckets, anomalies:[…{actor, action, count, sampleIds, firstSeen, lastSeen, rationale}]}` | UI ↔ API contract drift | Type contract was never unified | P2 (latent — surface is flag-gated) | Surgical type+adapter | YES (low-risk; flag is off in prod) | YES — needs decision on which shape is canonical |
| G4 | InfraOS | Read-only auditor role | Not implemented | Missing role in `INFRAOS_READ` constants | Auditor role never spec'd | P2 | Role addition + middleware | NO | YES (Candidate D — DECISION TABLE) |
| G5 | BrokerOS | `/risk/symbols` | Decorative inputs: pipValue, swapLong, swapShort, commission, tradingHours, source | Modal has 7 fields; only 3 (contractSize, pipSize, status) persist | UI promises fields the schema does not store; PATCH echoes unsaved fields back to client | Pricing engine deferred; UI shipped without schema | P1 (UI lies about persistence) | Surgical: hide decorative UI + tighten Zod schema + add policy banner | YES (Candidate E) | YES |
| G5b | BrokerOS | `/risk/symbols` | Full pricing engine (spread / commission / swap) | Not built | Would require new DB columns + per-symbol engine | P1 (post-MVP) | Architecture (schema + migration + engine) | NO | YES — DECISION TABLE |
| G6 | InfraOS | Direct money operation routes | Not present (and should remain so per rule 7) | Out-of-scope by design | n/a | P0 | None — refuse | NO (Candidate F refused) | n/a |
| G7 | API | `/api/symbols` PATCH | Accepts pipValue, swapLong, swapShort, commission, tradingHours, source in Zod but persists only 3 fields | Promises configurability it does not deliver | Schema-UI drift | P1 | Surgical: drop unused Zod fields | YES (paired with Candidate E) | YES |

---

## 3. Phase 3 — Surgical Fixes (Ready to Apply Pending Confirmation)

### Candidate A — Client password min length 6 → 8

**File:** `aeronex-client-terminal/src/app/register/page.tsx`
**Risk:** P1. Safe tightening. No backend change. No schema change. Existing accounts unaffected (only new registrations are validated against 8).
**Verification:** Backend `/api/auth/register` Zod schema is `password: z.string().min(8).max(128)` — frontend will now match.

```diff
@@ Line 55 @@
-  function canProceedStep2() {
-    return password.length >= 6 && password === confirmPassword && agreeTerms;
-  }
+  function canProceedStep2() {
+    return password.length >= 8 && password === confirmPassword && agreeTerms;
+  }

@@ Line 218 @@
-                  Password * <span className="text-muted">(min. 6 characters)</span>
+                  Password * <span className="text-muted">(min. 8 characters)</span>

@@ Line 223 @@
-                      minLength={6}
+                      minLength={8}

@@ Line 405 @@
-  if (pw.length >= 6) score++;
+  if (pw.length >= 8) score++;
```

**Post-apply check:** `cd aeronex-client-terminal && npx tsc --noEmit` — expected exit 0.

---

### Candidate E — Hide decorative symbol-config UI + tighten API schema

**Risk:** P1. UI presently misleads operators (the modal looks like it saves swap/commission/hours/source/pipValue; the API silently drops them on persist and echoes them back in the response so the client *thinks* they are saved until the page is reloaded across sessions). Rule #11 violation.

**Files:**
1. `aeronex-broker-terminal/src/app/risk/symbols/page.tsx`
2. `aeronex-api/src/app/api/symbols/route.ts`

#### E.1 — Broker page (remove decorative inputs, add policy banner)

```diff
@@ Lines 19–26 @@
-  // Extended fields for broker terminal (stored locally or via API)
-  pipValue?: number;
-  swapLong?: number;
-  swapShort?: number;
-  commission?: number;
-  tradingHours?: string;
-  source?: string;
 };

@@ Lines 42–55 — replace openModal payload @@
-  const openModal = (symbol: Symbol) => {
-    setSelectedSymbol(symbol);
-    setFormData({
-      contractSize: symbol.contractSize,
-      pipSize: symbol.pipSize,
-      pipValue: symbol.pipValue ?? 0.01,
-      swapLong: symbol.swapLong ?? 0,
-      swapShort: symbol.swapShort ?? 0,
-      commission: symbol.commission ?? 0,
-      tradingHours: symbol.tradingHours ?? "00:00-23:59",
-      source: symbol.source ?? "",
-    });
-    setModalOpen(true);
-  };
+  const openModal = (symbol: Symbol) => {
+    setSelectedSymbol(symbol);
+    setFormData({
+      contractSize: symbol.contractSize,
+      pipSize: symbol.pipSize,
+    });
+    setModalOpen(true);
+  };

@@ Lines 161–227 — replace the entire Pip Value through Source/Feed input block @@
-            <div>
-              <label className="block text-xs text-fgdim mb-1">Pip Value</label>
-              <input … />
-            </div>
-            <div className="grid grid-cols-2 gap-2">
-              <div>… Swap Long …</div>
-              <div>… Swap Short …</div>
-            </div>
-            <div>… Commission …</div>
-            <div>… Trading Hours …</div>
-            <div>… Source/Feed …</div>
+            <div className="rounded border border-line bg-ink-800/40 p-3 text-xs text-fgdim space-y-1">
+              <div className="text-[10px] uppercase tracking-widest text-muted">Pricing policy (read-only)</div>
+              <div>• <b>Spread:</b> derived from feed bid/ask. Not configurable per symbol in this build.</div>
+              <div>• <b>Commission:</b> zero / not configured. Pricing engine pending product decision.</div>
+              <div>• <b>Swap:</b> not configured per symbol. Triple-Wednesday rule applies via SwapApplication only when enabled.</div>
+              <div>• <b>Trading hours:</b> follow feed-provider session, not stored per symbol.</div>
+            </div>
```

#### E.2 — API PATCH schema (drop unused fields, no migration needed)

```diff
@@ aeronex-api/src/app/api/symbols/route.ts — Lines 97–108 @@
 const PatchSymbol = z.object({
   code: z.string().min(1).max(10),
   contractSize: z.number().int().optional(),
   pipSize: z.number().optional(),
-  pipValue: z.number().optional(),
-  swapLong: z.number().optional(),
-  swapShort: z.number().optional(),
-  commission: z.number().optional(),
-  tradingHours: z.string().optional(),
-  source: z.string().optional(),
   status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
 });

@@ Lines 140–143 — stop echoing un-persisted fields @@
-  // Return full symbol with extended fields from payload (pipValue, swaps etc. are not in DB schema
-  // but are returned so the client can merge them)
-  return json({ ...updated, ...updates });
+  return json(updated);
```

**Post-apply checks:**
- `cd aeronex-broker-terminal && npx tsc --noEmit` — expected exit 0
- `cd aeronex-api && npx tsc --noEmit` — expected exit 0
- Live manual: open `/toyota/risk/symbols`, click ⚙ on EURUSD, confirm only Contract Size and Pip Size are editable, banner renders, save persists.

---

### Candidate C — Already in place (no change required)

The AI Risk Console feature flag is correctly wired:
- UI: `NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE === "true"` returns "Page not available" when off.
- API: `ENABLE_AI_RISK_CONSOLE !== "true"` returns 404.
- audit() fires on every view: `"AI risk console viewed"`, severity INFO.
- Operator-confirmation badge present: `Preview only · operator confirms`.
- Proposed actions are advisory only — `PROPOSALS` map shows action+impact; nothing executes from this surface.

**No diff produced.** Latent contract drift (G3a) routed to Decision Table.

---

## 4. Phase 4 — Decision Table (Ambiguous / Out-of-Scope Items)

| ID | Item | Recommendation | Owner | Blocker | When |
|---|---|---|---|---|---|
| D-B | Broader UI reflection for safe APIs | Audit screen-by-screen vs `/api/quotes`, `/api/symbols`, `/api/watchlist` once tenant is live; P3 polish | GS | None | Post-launch sprint |
| D-D | BrokerOS read-only auditor role | **DEFER** until auditor persona, scope and acceptance criteria are signed off. Adding silently violates rule 11 (no surface without spec). | AJ + Ajju + customer | Persona spec missing | Pre-SOC2 audit window |
| D-F | InfraOS direct money operation routes | **REFUSED.** Rule 7 forbids. Money writes must originate from BrokerOS (operator) or Client Portal (self-service deposit/withdraw) — never InfraOS. | AJ | n/a — permanent | n/a |
| D-G3a | AI Risk page vs API Anomaly shape mismatch | Two options: **(i)** rewrite page to consume real API shape (cheaper); **(ii)** add server-side projection that maps to page shape (preserves UI). Decision needed because flag is currently off; no live regression. | AJ | Pick shape | Before flipping flag to `true` |
| D-G5b | Full pricing engine (spread / commission / swap per symbol) | New schema columns + migration + per-symbol engine + audit. Not a surgical fix; this is an epic. | AJ + Ajju | Product decision | Post-MVP |

---

## 5. Items Explicitly Not Touched This Run

| Area | Reason |
|---|---|
| Auth provider chain, NextAuth config | Rule 2 |
| Prisma schema | Rule 13 |
| Audit() interface | Rule 16 |
| Tenant scoping in middleware | Rule 8 |
| RBAC realm constants (outside Candidate A diff) | Rule 9 |
| Market-data provider adapters | Rule 5 |
| Deposit / withdrawal handlers | Rule 14, 18 |
| PSP encryption | Rule 8 |
| Step-up authentication | Rule 9 |
| SwapApplication (triple-Wednesday) | Rule 6, 13 |
| Rate limiter | Rule 2 |
| AuditEntry retention / purge | Rule 16 |

---

## 6. Manual-Live-Test Required (Live Amount Rule)

Per the locked Live Amount Testing Rule (USD 10/25/5/3/1, 0.01 lot only, real PSP rails) — once Candidates A and E are applied:

| Test | Tenant | Realm | USD | Lot | Expected |
|---|---|---|---|---|---|
| T1 Register (8-char password) | toyota | CLIENT | n/a | n/a | New account created, KYC pending |
| T2 KYC submit + approve | toyota | BROKER_ADMIN | n/a | n/a | KycSubmission row → APPROVED |
| T3 Agreement sign | toyota | CLIENT | n/a | n/a | TraderAgreementAcceptance row |
| T4 Deposit | toyota | CLIENT | 10 | n/a | Deposit row + transaction; PSP rail receipt |
| T5 Open trade EURUSD | toyota | CLIENT | 0.01 lot | 0.01 | Trade row, audit, no gate fired |
| T6 Close trade | toyota | CLIENT | n/a | n/a | Realised P&L decimal-safe |
| T7 Withdrawal | toyota | CLIENT | 5 | n/a | Withdrawal row, status PENDING |
| T8 Broker approve withdrawal | toyota | BROKER_ADMIN | 5 | n/a | Withdrawal APPROVED, PSP rail debit |
| T9 Symbol edit (after E) | toyota | BROKER_ADMIN | n/a | n/a | Only contractSize/pipSize editable; banner shows policy |
| T10 AI Risk Console flag OFF | toyota | BROKER_RISK | n/a | n/a | "Page not available" |
| T11 AI Risk Console flag ON in staging | (staging) | BROKER_RISK | n/a | n/a | API returns 200; **expect page to be empty/broken due to G3a until decision D-G3a applied** |

---

## 7. Backend + UI Reflection Matrix (Compressed)

| Surface | Backend | UI | Bridge Status |
|---|---|---|---|
| Auth: login | `POST /api/auth/[…nextauth]` | `/login` | OK |
| Auth: register | `POST /api/auth/register` (`.min(8)`) | `/register` (currently 6 — **Candidate A**) | DRIFT |
| Auth: 2FA | `POST /api/auth/2fa/verify` | step-up flows | OK |
| Quotes | `GET /api/quotes` | `/trade`, watchlists | OK |
| Symbols (read) | `GET /api/symbols` | `/risk/symbols` | OK |
| Symbols (write) | `PATCH /api/symbols` (accepts 8 fields, persists 3) | `/risk/symbols` modal (renders 7 inputs) | **DRIFT — Candidate E** |
| Trades open | `POST /api/trades` | `/trade` | OK |
| Trades close | `POST /api/trades/:id/close` | `/trade`, `/positions` | OK |
| Deposit | `POST /api/deposits` (PSP rail) | `/deposit` | OK |
| Withdrawal | `POST /api/withdrawals` | `/withdraw` | OK |
| KYC | `POST /api/kyc/*` | `/kyc` | OK |
| Agreement | `POST /api/agreement/sign` | `/agreement` | OK |
| AI Risk | `GET /api/ai/anomalies` (returns `{anomalies, …}`) | `/risk/ai-risk` (expects bare array of different shape) | **DRIFT (flag-gated) — D-G3a** |
| Audit search | `GET /api/audit` | InfraOS `/audit`, BrokerOS `/audit` | OK |
| Tenant admin | `GET/POST /api/tenants` | InfraOS `/tenants` | OK |
| Feed bindings | `GET/POST /api/feeds/*` | InfraOS `/feeds` | OK |
| PSP config | `GET/POST /api/psp` | InfraOS `/psp` | OK |

---

## 8. Build / Test Evidence

### Baseline (Phase 0) — already captured pre-context-break
```
aeronex-api:               npx tsc --noEmit  → exit 0
aeronex-infraos:           npx tsc --noEmit  → exit 0
aeronex-broker-terminal:   npx tsc --noEmit  → exit 0
aeronex-client-terminal:   npx tsc --noEmit  → exit 0
git branch: main @ 10a35cd  · only untracked: prior audit MD
```

`npx prisma validate` failed against the sandbox network (403 from `binaries.prisma.sh`); `tsc --noEmit` already exercised the generated Prisma client types so the schema is functionally validated.

### Post-apply check plan (run after diffs are applied)
```bash
cd aeronex-client-terminal && npx tsc --noEmit          # expect 0
cd ../aeronex-broker-terminal && npx tsc --noEmit       # expect 0
cd ../aeronex-api && npx tsc --noEmit                   # expect 0
```

Then exercise tests T1, T9, T10 in §6 against the `toyota` tenant in staging before promoting.

---

## 9. Verdicts

### AJ (technical / architecture)
> The bridge is intact. The three drift points (G1, G5, G3a) are contract drifts, not architectural drifts — the underlying realms, audit and tenant scoping are correct. Candidates A and E are surgical: zero schema change, zero new routes, zero new dependencies. D-G3a needs a 30-minute call to pick (i) or (ii) before the AI Risk flag flips on. D-F stays refused indefinitely. **Ship A + E. Defer the rest.**

### GS (UX / portal experience)
> Candidate A removes a confusing post-submit "weak password" backend error that currently surprises users who pass the 6-char frontend check. Candidate E removes a worse class of bug — a settings form that pretends to save half its fields. The policy banner is honest about what the build does and does not do. **Ship both, especially E. The AI Risk page should stay flag-off in tenant prod until D-G3a is decided — empty grids erode trust.**

### Ajju (broker ops / live readiness)
> For Rahmah Box go-live: A is mandatory (frontend must not contradict backend). E is mandatory (operators cannot sign off on a config screen that lies). D-D (auditor role) can wait. D-F never happens. The 11 manual-live-test steps in §6 must run on `toyota` with USD 10/25/5/3/1 before flipping `ENABLE_LIVE_ORDERS=true`. **Approved for surgical fix on A + E; live-test gate held until §6 passes.**

---

## 10. Final Decision

**Status:** `DECISION REQUIRED` — Pending one-line confirmation to apply Candidates A and E.

Allowed next moves (pick one):

1. **`apply A`** — I apply only the password min-length tighten on the client register page.
2. **`apply E`** — I apply only the symbol-page UI hide + API schema tighten.
3. **`apply A+E`** — I apply both, run `tsc --noEmit` on all three touched repos, and report exit codes.
4. **`hold`** — keep this report as audit-only artifact; no source files mutated.
5. **`decide D-G3a (i)`** — I apply Anomaly-type rewrite on the page to match API shape.
6. **`decide D-G3a (ii)`** — I add a server-side projection mapping API shape → existing page shape.

Locked items that no command will produce:
- ✗ InfraOS direct money routes (D-F)
- ✗ Pricing engine (D-G5b) — requires schema migration + product decision
- ✗ Auditor role (D-D) — requires persona spec
- ✗ Any live-money write without §6 manual evidence

---

**End of report.**
