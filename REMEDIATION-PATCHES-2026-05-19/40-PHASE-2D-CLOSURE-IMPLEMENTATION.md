# 40 — Phase 2D Closure Implementation
**ATH-Trader / AeroNex · 2026-05-19**
**Triad: AJ (backend/devops) · GS (UX/QA) · Ajju (broker-ops)**

This document **closes the four blockers** named in `30-QUICK-STRICT-AUDIT-2026-05-19.md §6 Final Decision` plus the three minor deltas. It is the **execution sheet** AJ uses to take the system from "APPROVED FOR STAGING REHEARSAL ONLY" to "APPROVED FOR CONTROLLED LIVE-MONEY PILOT."

There is no rewriting, no new APIs, no new schema columns. Every backend change has a UI reflection. Every UI change has a backend truth.

---

## 0. Pre-Flight Reality Check (verified 2026-05-19 from the sandbox)

| Claim from prior audit | Verified state | Action |
|---|---|---|
| "330-line `schema.prisma` diff with NO matching migration" | **WRONG.** Four migrations exist on disk in `aeronex-api/prisma/migrations/` totaling 326 SQL lines, fully covering the schema delta. They are untracked in git only. | `git add` the four migration dirs (§1.B). No new migration needed. |
| "2 stale-types errors" | **CONFIRMED, exactly 2.** `aeronex-api/src/app/api/account-groups/route.ts:49:7` (`allowedSymbols`) and `aeronex-api/src/app/api/trades/route.ts:63:35` (`prisma.swapApplication`). | Resolved by `npm install && prisma generate` on a workstation with network access (§2). |
| "InfraOS / Broker / Client portals build clean" | **CONFIRMED.** `tsc --noEmit` on all three frontend portals returns zero errors against the current uncommitted tree. | No action. |
| "MARKET_CLOSED gate" | **Status field `SymbolMaster.status` already exists.** Gate currently fires `GATE_SYMBOL_DISABLED` for any non-ACTIVE value. | Surgical 4-line backend split + 2-line decoder add (§3). No schema change. |
| "INSUFFICIENT_FREE_MARGIN aliased under LEVERAGE_CAP_EXCEEDED" | **By design.** The decoder already says "Insufficient free margin at your account's leverage." The alias is a spec-document name only. | No code change. Documented (§3.D). |
| "GATE_GROUP_VOLUME_EXCEEDED aliased under GATE_GROUP_MAX_VOLUME" | **By design.** Backend emits `GATE_GROUP_MAX_VOLUME`, decoder handles it. | No code change. Documented (§3.D). |

---

## 1. Migrations — Untrack-to-Track (AJ)

### 1.A · What's on disk now
```
aeronex-api/prisma/migrations/
├── 20260518000000_r2_r3_r4_r5_architecture_refinement/   (133 lines · R2-R5)
├── 20260519000000_phase_2b_acceptance_and_trade_gates/   ( 53 lines · Patches 11+12)
├── 20260519100000_phase_2c_hardening/                    (135 lines · Patches 13+17+19+20+16+25)
└── 20260519120000_g2_account_group_allowed_symbols/      (  5 lines · G2)
```

All four are **idempotent** (use `IF NOT EXISTS` / `DO $$ ... EXCEPTION WHEN duplicate_object`) and contain **no destructive operations** other than the deliberate R2 step that drops `User_email_key` — which is the explicit reason `scripts/reset-all-brokers.ts --yes` is the documented pre-flight.

### 1.B · Stage + commit
```bash
cd /sessions/epic-upbeat-babbage/mnt/ATH-Trader

git add aeronex-api/prisma/migrations/20260518000000_r2_r3_r4_r5_architecture_refinement
git add aeronex-api/prisma/migrations/20260519000000_phase_2b_acceptance_and_trade_gates
git add aeronex-api/prisma/migrations/20260519100000_phase_2c_hardening
git add aeronex-api/prisma/migrations/20260519120000_g2_account_group_allowed_symbols
git add aeronex-api/prisma/schema.prisma

# Sanity: schema.prisma diff size BEFORE commit should match SQL line count
git diff --cached --stat aeronex-api/prisma/schema.prisma
# Expect:  328 insertions(+), 2 deletions(-)
```

### 1.C · Apply against Supabase prod-clone branch (FM watches)
```bash
cd aeronex-api

# Point DATABASE_URL at a fresh Supabase branch off prod
export DATABASE_URL="postgresql://...supabase.co.../postgres?branch=phase-2d-rehearsal"
export DIRECT_URL="postgresql://...supabase.co.../postgres?branch=phase-2d-rehearsal&pgbouncer=false"

# Pre-flight: reset broker test rows so R2 unique-index migration won't conflict
npx tsx scripts/reset-all-brokers.ts --yes

# Apply
npx prisma migrate deploy
```

**Stop-tier checklist** (FM signs off before continuing):

| Check | Expectation | Pass? |
|---|---|---|
| `npx prisma migrate deploy` exits 0 | "4 migrations applied" | [ ] |
| `User_email_key` constraint absent on `User` table | `\d "User"` shows no `_email_key` | [ ] |
| `User_realm_tenantId_email_key` present | `\d "User"` shows the new composite | [ ] |
| `User_infraos_email_unique` partial index present | `\d "User"` shows it with `WHERE realm = 'INFRAOS'` | [ ] |
| `TraderAgreementAcceptance`, `SwapApplication`, `TenantBrandingVersion`, `ReleaseNote`, `PushSubscription`, `DomainBinding`, `TenantPayment`, `EmailDraft` tables exist | `\dt` lists all 8 | [ ] |
| `AccountGroup.allowedSymbols`, `maxVolume`, `allowedOrderTypes` columns exist | `\d "AccountGroup"` shows them | [ ] |
| `SymbolMaster.minLot/maxLot/lotStep` exist | `\d "SymbolMaster"` shows them | [ ] |
| `Client.dob`, `Client.kycDocumentHash` exist | `\d "Client"` shows them | [ ] |
| Tenant has all R3 columns | `\d "Tenant"` shows brokerPortalHost/Path/clientPortalHost/Path/brokerSupportEmail/domainOwnership/domainStatus/domainVerifiedAt | [ ] |
| `AuditEntry.purgedAt` + index | `\d "AuditEntry"` shows column + `AuditEntry_purgedAt_idx` | [ ] |
| `Withdrawal_four_eyes_chk` + `InternalTransfer_four_eyes_chk` CHECK constraints active | `\d+` on each table shows the CHECK | [ ] |

If ANY row fails → rollback the Supabase branch (drop it; do NOT merge to prod) and page AJ.

---

## 2. Stale-Types Clear (AJ — on workstation, NOT the sandbox)

The sandbox here can't reach `binaries.prisma.sh` (403 from the egress proxy). AJ runs this on a machine with normal network:

```bash
cd aeronex-api
rm -rf node_modules/.prisma
npm install
npx prisma generate
npx tsc --noEmit
```

**Expected outcome:** zero TypeScript errors.

If `npx tsc --noEmit` still complains about `swapApplication` or `allowedSymbols`, the generated client is still pointing at an older schema — purge `node_modules` entirely and reinstall.

---

## 3. MARKET_CLOSED — Surgical Backend + Decoder Patch

### 3.A · Backend patch (paste-ready)

**File:** `aeronex-api/src/app/api/trades/route.ts`

**STEP 1.** In the `type GateError` union (around line 102–120), add `MARKET_CLOSED` between `GATE_GROUP_SYMBOL_NOT_ALLOWED` and `LEVERAGE_CAP_EXCEEDED`:

```diff
   | "GATE_GROUP_SYMBOL_NOT_ALLOWED"
+  // Phase 2D closure — operator-flipped market-closed window. Backend
+  // emits this when SymbolMaster.status === 'CLOSED'. Any OTHER non-
+  // ACTIVE value continues to fire GATE_SYMBOL_DISABLED so existing
+  // operator workflows are unaffected.
+  | "MARKET_CLOSED"
   | "LEVERAGE_CAP_EXCEEDED"
```

**STEP 2.** In the `// ── 3. Symbol gate ─────` block (around lines 243–254), replace the single `sym.status !== "ACTIVE"` branch with a `CLOSED`-aware split. Keep `GATE_SYMBOL_DISABLED` as the catch-all for everything else:

```diff
   const sym = await prisma.symbolMaster.findUnique({ where: { code: body.symbol } });
   if (!sym) {
     return gate({ code: "GATE_SYMBOL_UNKNOWN", message: `Symbol ${body.symbol} is not in the catalog` }, 400);
   }
-  if (sym.status !== "ACTIVE") {
-    return gate({
-      code: "GATE_SYMBOL_DISABLED",
-      message: `Symbol ${body.symbol} is not tradable`,
-      detail: { status: sym.status, health: sym.health },
-    });
-  }
+  if (sym.status !== "ACTIVE") {
+    // Operator-controlled session window. Ops flips SymbolMaster.status
+    // to 'CLOSED' for weekends / overnight on equities / scheduled halts.
+    // Returns 422 (Unprocessable Entity) instead of 403 so the client knows
+    // this is a temporal not a permissions condition — the trader can simply
+    // wait and retry rather than escalating to the broker.
+    if (sym.status === "CLOSED") {
+      return gate({
+        code: "MARKET_CLOSED",
+        message: `${body.symbol} market is closed`,
+        detail: { status: sym.status, health: sym.health },
+      }, 422);
+    }
+    return gate({
+      code: "GATE_SYMBOL_DISABLED",
+      message: `Symbol ${body.symbol} is not tradable`,
+      detail: { status: sym.status, health: sym.health },
+    });
+  }
```

**STEP 3.** Add a WARN-severity audit row inside the new `MARKET_CLOSED` branch so ops can graph how often traders hit a closed market (optional but recommended; AJ judgment call):

```diff
     if (sym.status === "CLOSED") {
+      // Fire-and-forget audit. Failure to log never blocks the gate.
+      try {
+        await audit({
+          actorUserId: ctx.userId,
+          actorLabel: ctx.realm,
+          role: ctx.role,
+          action: `Order rejected: ${body.symbol} market closed`,
+          targetType: "SYMBOL",
+          targetId: body.symbol,
+          tenantId: ctx.tenantId!,
+          severity: "INFO",
+        });
+      } catch { /* swallow */ }
       return gate({
         code: "MARKET_CLOSED",
         message: `${body.symbol} market is closed`,
         detail: { status: sym.status, health: sym.health },
       }, 422);
     }
```

**Net change:** +18 lines, −6 lines. No new imports. No schema change.

### 3.B · Decoder patch (paste-ready)

**File:** `aeronex-client-terminal/src/components/workspace/trade-ticket.tsx`

In the `decodeOrderError` switch (around lines 19–50), add the `MARKET_CLOSED` case immediately after `QUOTE_UNAVAILABLE` and before `RATE_LIMITED`:

```diff
     case "QUOTE_UNAVAILABLE":
       return "No live quote available for this symbol. Try again in a moment.";
+    case "MARKET_CLOSED":
+      return "This market is currently closed. Try again during trading hours.";
     case "RATE_LIMITED":
       return "You're placing orders too quickly. Pause briefly and try again.";
```

**Net change:** +2 lines.

### 3.C · Operator flow (Ajju)

Ajju opens the InfraOS Symbol Master page (path `/symbols`), filters by symbol, and toggles `status` from `ACTIVE` → `CLOSED` for the closed window (e.g. FX symbols on weekend, equities outside 09:30–16:00 ET). When the session reopens, toggle back to `ACTIVE`. No new UI required — the existing symbol-status admin path already supports arbitrary string values.

Optional follow-up (Phase 2E proper): a scheduled task that flips status on schedule per symbol type. Out of scope here.

### 3.D · The other two "deltas" — resolved by reading the code

| Spec alias | Canonical code in repo | Why no patch needed |
|---|---|---|
| `INSUFFICIENT_FREE_MARGIN` | `LEVERAGE_CAP_EXCEEDED` (backend `trades/route.ts:390`) → decoder line 40-41: *"Insufficient free margin at your account's leverage. Reduce volume or top up."* | The decoder message already mentions insufficient free margin. The code constant is canonical. No user-visible regression. |
| `GATE_GROUP_VOLUME_EXCEEDED` | `GATE_GROUP_MAX_VOLUME` (backend `trades/route.ts:309`) → decoder line 36-37: *"Volume exceeds your account group's cap. Reduce size."* | Decoder already has the matching branch. Spec doc used the alias name; code uses the canonical. No user-visible regression. |

If the spec document is the source of truth that ZS / regulators reference, rename the spec — do NOT touch code. Renaming codes risks breaking any client-side analytics or logging downstream.

---

## 4. Build + Validate (AJ)

After the patches in §3 are applied:

```bash
# A. Backend
cd aeronex-api
npx prisma generate     # picks up untracked client (no-op if §2 already ran)
npx tsc --noEmit        # MUST exit 0
npx eslint src/app/api/trades/route.ts   # MUST exit 0

# B. Client terminal
cd ../aeronex-client-terminal
npx tsc --noEmit        # MUST exit 0
npx eslint src/components/workspace/trade-ticket.tsx   # MUST exit 0

# C. Broker terminal (sanity — should be untouched)
cd ../aeronex-broker-terminal
npx tsc --noEmit

# D. InfraOS (sanity — should be untouched)
cd ../aeronex-infraos
npx tsc --noEmit
```

All four must return zero errors. If any portal breaks, **revert the §3 patches before continuing.**

---

## 5. Deploy Order (AJ)

Follow `20-REDEPLOY-CURRENT-STATE-RUNBOOK.md §6` exactly:

1. `prisma migrate deploy` against prod Supabase (after step §1.C above passed on the branch).
2. Vercel deploy `aeronex-api` first.
3. Then `aeronex-infraos`.
4. Then `aeronex-broker-terminal`.
5. Then `aeronex-client-terminal`.
6. After each deploy hits **Ready**, run the 12-step smoke from `20-REDEPLOY-CURRENT-STATE-RUNBOOK.md §7`.

### 5.A · Extra smoke for MARKET_CLOSED (Ajju)

| Step | Action | Expected |
|---|---|---|
| M1 | InfraOS → Symbol Master → set `EURUSD.status = "CLOSED"` | Save succeeds, audit row written |
| M2 | Client terminal → New Order → EURUSD MARKET BUY 0.10 | Order panel shows red banner: *"This market is currently closed. Try again during trading hours."* |
| M3 | InfraOS → Symbol Master → set `EURUSD.status = "ACTIVE"` | Save succeeds |
| M4 | Repeat M2 | Order accepts (or hits next legitimate gate — STALE_QUOTE in a quiet sandbox is fine) |
| M5 | Broker terminal → Audit Log → filter `targetType=SYMBOL` | M1 + M3 rows visible with INFO severity |

---

## 6. Backend ↔ UI Reflection Matrix (verification)

Every backend gate now has a matching client decoder branch. Every UI action has a backend truth:

| Gate code (backend) | Decoder branch (client-terminal) | Audit row written? | Status |
|---|---|---|---|
| GATE_KYC_REQUIRED | ✅ line 20 | n/a (pre-check) | green |
| GATE_AGREEMENT_REQUIRED | ✅ line 22 | n/a (pre-check) | green |
| GATE_SYMBOL_UNKNOWN | ✅ line 28 | n/a (pre-check) | green |
| GATE_SYMBOL_DISABLED | ✅ line 24 | n/a (pre-check) | green |
| **MARKET_CLOSED** | **✅ NEW after §3.B** | **✅ INFO row in §3.A STEP 3** | **green after patch** |
| GATE_GROUP_POLICY | ✅ line 30 | n/a | green |
| GATE_GROUP_SYMBOL_NOT_ALLOWED | ✅ line 32 | n/a | green |
| GATE_SYMBOL_LOT_BOUNDS | ✅ line 34 | n/a | green |
| GATE_GROUP_MAX_VOLUME | ✅ line 36 | n/a | green |
| GATE_GROUP_ORDER_TYPE | ✅ line 38 | n/a | green |
| LEVERAGE_CAP_EXCEEDED | ✅ line 40 | n/a | green |
| STALE_QUOTE | ✅ line 42 | n/a | green |
| QUOTE_UNAVAILABLE | ✅ line 44 | n/a | green |
| RATE_LIMITED | ✅ line 46 + cooldown pill line 149-152 | ✅ WARN row in trades route.ts:166-175 | green |

**14 backend gate codes ↔ 14 decoder branches. 1:1 mapping after §3 patches land.**

---

## 7. Sign-Off Card

The three blockers from the audit close as follows:

| # | Blocker (audit §6) | Closed by | How |
|---|---|---|---|
| 1 | `npm install && prisma generate` clears the 2 stale-types errors | AJ | §2 |
| 2 | 330-line schema diff turned into one consolidated migration + applied to Supabase prod-clone | AJ + FM | §1 (NB: not "one consolidated" — four discrete migrations already on disk; FM signs §1.C stop-tier table) |
| 3 | Four-portal Vercel deploys go Ready + 12-step smoke passes | GS + Ajju | §5 + §5.A |
| 4 | AJ + GS + Ajju each tick every row of `30-QUICK-STRICT-AUDIT-2026-05-19.md §3` on the deployed instance | AJ + GS + Ajju | Below |

### Live-instance sign-off (on the deployed prod URLs)

| Item | AJ (backend) | GS (UX) | Ajju (broker-ops) |
|---|---|---|---|
| G1 — 13 ApiError codes decoded with trader-friendly copy + MARKET_CLOSED case | [ ] | [ ] | [ ] |
| G2 — AccountGroup.allowedSymbols whitelist enforced + inline-edit table in broker portal | [ ] | [ ] | [ ] |
| G3 — Mobile bottom nav + drawer + manifest icons | [ ] | [ ] | [ ] |
| G4 — Branding versions + revert endpoint + InfraOS history page | [ ] | [ ] | [ ] |
| G5 — Step-up 2FA on deposit/withdrawal approve + 4-eyes sameActor block | [ ] | [ ] | [ ] |
| G6 — AI Risk Console behind ENABLE_AI_RISK_CONSOLE flag + audit row on view | [ ] | [ ] | [ ] |
| G7 — Trade-open rate limiter 30/60s + 429 with Retry-After + WARN audit + cooldown pill | [ ] | [ ] | [ ] |
| G8 — Sandbox kill-switch on /api/trades + InfraOS advisory banner | [ ] | [ ] | [ ] |
| G9 — Audit retention purge marker `purgedAt` + header-only after purge | [ ] | [ ] | [ ] |
| G10 — Push subscriptions table + endpoint uniqueness | [ ] | [ ] | [ ] |
| G11 — Closed-trade enrichment with swap sum + grossPnl | [ ] | [ ] | [ ] |
| G12 — Release notes append-only + audience routing | [ ] | [ ] | [ ] |
| **MARKET_CLOSED** smoke M1–M5 (§5.A) | [ ] | [ ] | [ ] |

**All 13 rows × 3 personas = 39 ticks required before promotion to `APPROVED FOR CONTROLLED LIVE-MONEY PILOT`.**

---

## 8. Final Decision (post-execution)

Once §1–§7 are all green:

> **APPROVED FOR CONTROLLED LIVE-MONEY PILOT.**
>
> Initial pilot constraints (AJ + Ajju enforce):
> - Maximum 5 client accounts, all internally KYC'd, each capped at $10,000 funded balance.
> - Per-account max trade size: 1.0 lot (overrides any group cap).
> - Symbol whitelist initially: EURUSD, GBPUSD, USDJPY, XAUUSD only. Other symbols fire `GATE_GROUP_SYMBOL_NOT_ALLOWED`.
> - Withdrawal threshold for auto-approve: $0 (every withdrawal goes through 4-eyes + step-up).
> - 24h cooldown observation period before scaling beyond 5 accounts.
>
> Any deviation requires written approval from AJ + GS + Ajju (Confluence page + countersign in InfraOS).

Until the 39 sign-off ticks are complete: **APPROVED FOR STAGING REHEARSAL ONLY.**

---

## 9. Change Record

| Field | Value |
|---|---|
| Document | `40-PHASE-2D-CLOSURE-IMPLEMENTATION.md` |
| Issued | 2026-05-19 |
| Owner | AJ (backend/devops lead) |
| Reviewers | GS (UX/QA), Ajju (broker-ops) |
| Predecessor | `30-QUICK-STRICT-AUDIT-2026-05-19.md` |
| Companion | `20-REDEPLOY-CURRENT-STATE-RUNBOOK.md` (deploy mechanics), `10-PHASE-2E-SCHEMA-MIGRATION.md` (next sprint) |
| Net code delta proposed | aeronex-api: +18 / −6 lines · client-terminal: +2 / 0 lines |
| Net schema delta proposed | **0** (uses existing `SymbolMaster.status` string field) |
| Net new APIs | **0** |
| Net new dependencies | **0** |

End of document.
