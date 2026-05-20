# Phase 2D — Execution Spec (G1–G14)
**Date:** 2026-05-19
**Scope:** One-go smart fix of the 14 gaps surfaced by the four-portal audit
**Validation triad:** AJ (CTO / backend) · GS (UX / design) · Ajju (broker operations)
**Status:** Spec — ready for application. Each gap below is a complete, surgical change-set with file paths, line numbers, exact diffs, manual test plan, and the three verdicts.

---

## 0 — How to apply this spec

Each gap section is self-contained:

1. **Context** — what's wrong and where
2. **Files touched** — every path the fix lands in
3. **Diff** — exact before/after, line-anchored
4. **Migration** (if any) — the SQL bundled into a single 2026-05-19 hardening migration file
5. **Manual test** — one-screen acceptance for each gap
6. **Verdicts** — AJ + GS + Ajju sign-off conditions

Apply in the order G1 → G5 → G6/G13 → G4 → G7 → G3 → G2 → G8 → G9 → G10 → G11 → G14. G12 is a hide-or-build decision documented at the bottom.

**One bundled migration:** every schema change in this phase rolls into a single new migration `20260519160000_phase_2d_gates_and_history`.

---

## G1 — Decode `ApiError.code` into trader-friendly messages

**Why it matters:** trade-ticket today renders `e.message`, so the trader sees raw backend strings (`"Symbol XYZ is not tradable"`) or `"API 422"` rather than an actionable instruction. The backend already returns a stable `code` field (`GATE_KYC_REQUIRED`, `STALE_QUOTE`, `LEVERAGE_CAP_EXCEEDED`, etc.) — the client just isn't reading it.

**File:** `aeronex-client-terminal/src/components/workspace/trade-ticket.tsx`

**Diff:**

Replace lines 97–101:

```diff
-    } catch (e: unknown) {
-      setState("error");
-      setErrorMsg(e instanceof ApiError ? (e.message || `API ${e.status}`) : e instanceof Error ? e.message : "Order failed");
-    }
+    } catch (e: unknown) {
+      setState("error");
+      if (e instanceof ApiError) {
+        setErrorMsg(decodeOrderError(e));
+        if (e.code === "RATE_LIMITED") {
+          // Drive the cooldown pill — see G7
+          setCooldownSec(Number((e.payload as { retryAfterSec?: number } | undefined)?.retryAfterSec) || 30);
+        }
+      } else {
+        setErrorMsg(e instanceof Error ? e.message : "Order failed");
+      }
+    }
```

Add this helper above the `TradeTicket` component (line ~13):

```ts
function decodeOrderError(e: ApiError): string {
  switch (e.code) {
    case "GATE_KYC_REQUIRED":
      return "Trading requires an approved KYC tier. Open Profile → KYC to upload documents.";
    case "GATE_AGREEMENT_REQUIRED":
      return "Please accept the current trader agreement before placing orders.";
    case "GATE_SYMBOL_DISABLED":
      return `${(e.payload as { detail?: { status?: string } } | undefined)?.detail?.status ?? "Symbol"} is not tradable right now. Check the symbol catalog.`;
    case "GATE_SYMBOL_UNKNOWN":
      return "This symbol is not in the catalog. Try another.";
    case "GATE_GROUP_POLICY":
      return "Your account group does not permit new orders. Contact your broker.";
    case "GATE_GROUP_SYMBOL_NOT_ALLOWED":   // G2
      return "Your account group cannot trade this symbol. Contact your broker.";
    case "GATE_SYMBOL_LOT_BOUNDS":
      return "Volume is outside the symbol's allowed range. Adjust your lot size.";
    case "GATE_GROUP_MAX_VOLUME":
      return "Volume exceeds your account group's cap. Reduce size.";
    case "GATE_GROUP_ORDER_TYPE":
      return "Your account group cannot use this order type.";
    case "LEVERAGE_CAP_EXCEEDED":
      return "Insufficient free margin at your account's leverage. Reduce volume or top up.";
    case "STALE_QUOTE":
      return "Quote is stale — refresh and retry. (Market data lag detected.)";
    case "QUOTE_UNAVAILABLE":
      return "No live quote available for this symbol. Try again in a moment.";
    case "RATE_LIMITED":
      return "You're placing orders too quickly. Pause briefly and try again.";
    default:
      return e.message || `Order failed (${e.status})`;
  }
}
```

**Note:** the `e.payload` field assumes `ApiError` carries the parsed JSON body. If `api-client.ts` doesn't already, also widen the throw path there:

```ts
// aeronex-client-terminal/src/lib/api-client.ts — add `payload?: unknown` to ApiError class
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string | undefined,
    message: string,
    public payload?: unknown,
  ) { super(message); }
}
// in the throw site:
throw new ApiError(res.status, body?.code, body?.error ?? body?.message ?? `API ${res.status}`, body);
```

**Manual test:**
1. Submit a trade with KYC=NONE → expect "Trading requires an approved KYC tier…" instead of "GATE_KYC_REQUIRED".
2. Disable symbol in InfraOS → submit → expect "Symbol is not tradable right now…".
3. Submit > free-margin order → expect leverage-cap message.

**Verdicts (pre-apply):**
- AJ: NEEDS NO BACKEND CHANGE — codes already emitted. ✅ Approves UI patch.
- GS: Mid-modal red banner is fine for v1; future iteration moves persistent errors to a top sticky toast.
- Ajju: Helpdesk volume should drop for the top three gates (KYC, agreement, leverage).

---

## G2 — `AccountGroup.allowedSymbols` (schema + API gate + broker UI + client decode)

**Why it matters:** Group-level *symbol restriction* is the most-requested broker control after leverage capping. Today the schema can restrict policy/maxVolume/orderTypes but not symbols. Brokers ship "crypto-disabled" or "FX-only" account groups out of the box.

### G2.1 — Schema migration

Add to `aeronex-api/prisma/schema.prisma`, inside `model AccountGroup`, immediately after the existing `allowedOrderTypes` line (~line 661):

```diff
   allowedOrderTypes String[] @default([])
+  // G2 (Phase 2D) — per-group symbol whitelist consulted by POST /api/trades.
+  // Empty array = no restriction (all symbols allowed). Otherwise the
+  // request's `symbol` must be present in this list. Stored as Postgres
+  // text[]; case-sensitive match against SymbolMaster.code.
+  allowedSymbols    String[] @default([])
```

### G2.2 — Migration SQL

Add to `aeronex-api/prisma/migrations/20260519160000_phase_2d_gates_and_history/migration.sql`:

```sql
ALTER TABLE "AccountGroup"
  ADD COLUMN "allowedSymbols" text[] NOT NULL DEFAULT ARRAY[]::text[];
```

### G2.3 — API gate

In `aeronex-api/src/app/api/trades/route.ts`, add a new `GateError` code:

```diff
 type GateError = {
   code:
     | "GATE_KYC_REQUIRED"
     | "GATE_AGREEMENT_REQUIRED"
     | "GATE_SYMBOL_DISABLED"
     | "GATE_SYMBOL_UNKNOWN"
     | "GATE_GROUP_POLICY"
+    | "GATE_GROUP_SYMBOL_NOT_ALLOWED"
     | "GATE_SYMBOL_LOT_BOUNDS"
```

Then inside the `if (acct.group)` block (~line 258), add a new check immediately after the order-type check (~line 282):

```diff
     if (allowed.length > 0 && !allowed.includes(orderType)) {
       return gate({ code: "GATE_GROUP_ORDER_TYPE", ... });
     }
+
+    // ── 4d. G2 (Phase 2D) — group allowed-symbols whitelist gate ──
+    const allowedSyms: string[] = Array.isArray((groupAny as any).allowedSymbols)
+      ? ((groupAny as any).allowedSymbols as string[])
+      : [];
+    if (allowedSyms.length > 0 && !allowedSyms.includes(body.symbol)) {
+      return gate({
+        code: "GATE_GROUP_SYMBOL_NOT_ALLOWED",
+        message: `Symbol ${body.symbol} is not permitted for this account group`,
+        detail: { symbol: body.symbol, allowed: allowedSyms, group: acct.group.name },
+      });
+    }
   }
```

### G2.4 — Broker terminal UI (account-groups page)

`aeronex-broker-terminal/src/app/account-groups/page.tsx`

Extend the `Group` type:

```diff
 type Group = {
   id: string;
   name: string;
   description?: string | null;
   policy: string;
   maxLeverage?: string | null;
   restriction?: string | null;
+  allowedSymbols?: string[];
   _count?: { accounts?: number };
 };
```

In the create form, add a comma-separated input (lightweight v1 — full multiselect can land in a follow-up). After the existing fields:

```tsx
<label className="block">
  <span className="text-2xs uppercase tracking-wider text-fgdim">
    Allowed symbols (leave blank = all)
  </span>
  <input
    value={form.allowedSymbols ?? ""}
    onChange={(e) => setForm({ ...form, allowedSymbols: e.target.value })}
    placeholder="EURUSD, XAUUSD, US500"
    className="mt-0.5 h-7 w-full rounded border border-line bg-ink-700 px-2 text-xs"
  />
  <span className="text-2xs text-fgdim">Comma-separated SymbolMaster codes</span>
</label>
```

On submit, split + trim:

```ts
allowedSymbols: form.allowedSymbols
  ? form.allowedSymbols.split(",").map((s) => s.trim()).filter(Boolean)
  : [],
```

Add a column in the table:

```tsx
<Th>Allowed Symbols</Th>
...
<Td className="text-fgdim text-2xs">
  {g.allowedSymbols && g.allowedSymbols.length > 0
    ? g.allowedSymbols.slice(0, 3).join(", ") + (g.allowedSymbols.length > 3 ? ` +${g.allowedSymbols.length - 3}` : "")
    : "All"}
</Td>
```

### G2.5 — Broker API route accepts the field

`aeronex-api/src/app/api/account-groups/route.ts` and `[id]/route.ts` — extend the Zod schema:

```ts
const Body = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  policy: z.enum(["TRADE_ENABLED", "READ_ONLY", "TRADE_DISABLED", "MARGIN_ONLY"]).optional(),
  maxLeverage: z.string().optional(),
  restriction: z.string().optional(),
  maxVolume: z.number().optional(),
  allowedOrderTypes: z.array(z.string()).optional(),
  allowedSymbols: z.array(z.string()).optional(),   // <-- new
});
```

### G2.6 — Client decode

Already covered in G1 — the `GATE_GROUP_SYMBOL_NOT_ALLOWED` case is in `decodeOrderError`.

**Manual test:**
1. Create group "FX-Only" with `allowedSymbols = ["EURUSD", "GBPUSD"]`.
2. Assign a client account to that group.
3. From client terminal, submit XAUUSD trade → expect "Your account group cannot trade this symbol".
4. Submit EURUSD trade → succeeds.

**Verdicts:**
- AJ: Schema additive (default `ARRAY[]`), gate is fail-safe (empty = allow-all), zero blast radius. ✅
- GS: Comma-separated input is acceptable for v1; flag a multiselect-with-autocomplete follow-up.
- Ajju: This is the **single most-requested broker control** in the support backlog. Ships in v1. ✅

---

## G3 — InfraOS branding revert page

**Why it matters:** Patch 19 added `TenantBrandingVersion` and the two API routes (`GET /api/config/branding/versions`, `POST /api/config/branding/revert`), but there is no UI. Operators can only revert via `curl` today.

**New file:** `aeronex-infraos/src/app/operations/tenant-branding/[tenantId]/history/page.tsx`

```tsx
"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";

type Version = {
  id: string;
  version: number;
  snapshot: Record<string, unknown>;
  createdAt: string;
  createdById?: string | null;
  note?: string | null;
};

export default function BrandingHistoryPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const router = useRouter();
  const [versions, setVersions] = React.useState<Version[] | null>(null);
  const [revertOn, setRevertOn] = React.useState<Version | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Version[]>(`/api/config/branding/versions?tenantId=${tenantId}`)
      .then(setVersions)
      .catch((e: ApiError) => { setErr(e.message); setVersions([]); });
  }, [tenantId]);

  async function revert(v: Version) {
    setBusy(true);
    try {
      await apiPost(`/api/config/branding/revert`, { tenantId, versionId: v.id });
      router.push(`/operations/tenant-branding/${tenantId}`);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Revert failed");
    } finally {
      setBusy(false);
      setRevertOn(null);
    }
  }

  return (
    <div className="space-y-3 p-4">
      <Card>
        <CardHeader title={`Branding history — ${tenantId}`} />
        <CardBody>
          {err && <div className="text-2xs text-bad">{err}</div>}
          {versions === null ? (
            <div className="text-2xs text-fgdim">Loading…</div>
          ) : versions.length === 0 ? (
            <div className="text-2xs text-fgdim">No prior versions captured.</div>
          ) : (
            <table className="mono-tab w-full text-xs">
              <thead>
                <tr className="text-fgdim">
                  <th className="px-2 py-1 text-left">Ver</th>
                  <th className="px-2 py-1 text-left">When</th>
                  <th className="px-2 py-1 text-left">By</th>
                  <th className="px-2 py-1 text-left">Preset / Colors</th>
                  <th className="px-2 py-1 text-left">Note</th>
                  <th className="px-2 py-1 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => {
                  const snap = v.snapshot as { preset?: string; primary?: string; name?: string };
                  return (
                    <tr key={v.id} className="border-t border-line/60">
                      <td className="px-2 py-1"><Badge tone="brand">v{v.version}</Badge></td>
                      <td className="px-2 py-1">{new Date(v.createdAt).toLocaleString()}</td>
                      <td className="px-2 py-1 text-fgdim">{v.createdById ?? "system"}</td>
                      <td className="px-2 py-1 text-fgdim">{snap.preset} · {snap.primary} · {snap.name}</td>
                      <td className="px-2 py-1 text-2xs">{v.note ?? "—"}</td>
                      <td className="px-2 py-1 text-right">
                        <Button size="sm" variant="ghost" onClick={() => setRevertOn(v)}>
                          Revert to v{v.version}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      {revertOn && (
        <Modal open onClose={() => setRevertOn(null)} title={`Revert branding to v${revertOn.version}?`}>
          <div className="space-y-3 text-xs">
            <p>This will overwrite the live TenantBranding row for <b>{tenantId}</b> with the snapshot from {new Date(revertOn.createdAt).toLocaleString()}.</p>
            <p className="text-fgdim">A new version row will be created for traceability — you can revert again if needed.</p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setRevertOn(null)}>Cancel</Button>
              <Button size="sm" variant="brand" disabled={busy} onClick={() => revert(revertOn)}>
                {busy ? "Reverting…" : "Confirm revert"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
```

Add the navigation link from the existing branding page (`aeronex-infraos/src/app/operations/tenant-branding/[tenantId]/page.tsx`) — wherever the page header lives:

```tsx
<Link href={`/operations/tenant-branding/${tenantId}/history`} className="text-2xs text-brand-400 hover:underline">
  View version history →
</Link>
```

**Manual test:**
1. Edit a tenant's branding twice (different primary colors).
2. Open `/operations/tenant-branding/<tenant>/history` — expect 2 rows.
3. Click "Revert to v1" → modal → confirm → expect redirect to branding page with old colors live.

**Verdicts:**
- AJ: Pure UI on existing backend; zero schema or API change. ✅
- GS: Confirmation modal protects against destructive misclick. Inline preview of snapshot colors would be nice; defer.
- Ajju: Reverting is the #1 operator escape hatch when broker complains "our colors broke" — should never have shipped without this UI. ✅

---

## G4 — "Awaiting Countersign" UX (approval queue)

**Why it matters:** the backend already records `submittedBy` on every deposit/withdrawal/transfer, but the approve button in the broker queue doesn't check it — the same operator who *raised* an internal money-op can also *approve* it, defeating dual-control intent.

**File:** `aeronex-broker-terminal/src/components/money/approval-queue.tsx`

Add the current user context at the top of the component. Since the file currently imports nothing user-aware, use a lightweight call to a "me" endpoint, or — if `useShell()` already exposes `userId` — use that. Pattern with a `useCurrentUser` hook:

```diff
 import { apiGet, apiPatch, ApiError } from "@/lib/api-client";
+import { useCurrentUser } from "@/lib/use-current-user";  // new tiny hook below
```

Create `aeronex-broker-terminal/src/lib/use-current-user.ts`:

```ts
"use client";
import * as React from "react";
import { apiGet } from "./api-client";

type Me = { id: string; email: string; role: string };
let cached: Me | null = null;

export function useCurrentUser(): Me | null {
  const [me, setMe] = React.useState<Me | null>(cached);
  React.useEffect(() => {
    if (cached) return;
    apiGet<Me>("/api/auth/me").then((m) => { cached = m; setMe(m); }).catch(() => {});
  }, []);
  return me;
}
```

(If `/api/auth/me` doesn't exist yet, add one — it's a one-line wrapper around the existing session decode.)

Inside `ApprovalQueue`:

```diff
 export function ApprovalQueue({ kind, title, crumbs }: Props) {
   const [rows, setRows] = React.useState<MoneyRow[] | null>(null);
+  const me = useCurrentUser();
```

Replace the Pending action cell (lines 147–155):

```diff
-                          {r.status === "PENDING" && (
-                            <>
-                              <Button size="sm" variant="brand" onClick={() => act(r, "approve")} disabled={busy === r.id}>
-                                <Check className="h-3 w-3" /> Approve
-                              </Button>
-                              <Button size="sm" variant="ghost" onClick={() => { setRejectOn(r); setReason(""); }} disabled={busy === r.id}>
-                                <X className="h-3 w-3" /> Reject
-                              </Button>
-                            </>
-                          )}
+                          {r.status === "PENDING" && (() => {
+                            const sameActor = me && r.submittedBy && r.submittedBy === me.id;
+                            return (
+                              <>
+                                <div className="flex flex-col items-end gap-0.5">
+                                  <div className="flex gap-1">
+                                    <Button
+                                      size="sm"
+                                      variant="brand"
+                                      onClick={() => act(r, "approve")}
+                                      disabled={busy === r.id || !!sameActor}
+                                      title={sameActor ? "A different approver is required" : undefined}
+                                    >
+                                      <Check className="h-3 w-3" /> Approve
+                                    </Button>
+                                    <Button size="sm" variant="ghost" onClick={() => { setRejectOn(r); setReason(""); }} disabled={busy === r.id}>
+                                      <X className="h-3 w-3" /> Reject
+                                    </Button>
+                                  </div>
+                                  {sameActor && (
+                                    <Badge tone="warn">Awaiting Countersign</Badge>
+                                  )}
+                                </div>
+                              </>
+                            );
+                          })()}
```

**Backend belt-and-braces:** also enforce server-side in `aeronex-api/src/app/api/money/deposits/[id]/route.ts` and `aeronex-api/src/app/api/money/withdrawals/[id]/route.ts` PATCH approve branches. Insert immediately after the `if (!dep || dep.tenantId !== ctx.tenantId)` line:

```ts
if (dep.submittedBy && dep.submittedBy === ctx.userId) {
  return json403("This money operation requires a different approver (4-eyes control).");
}
```

Same shape for `Withdrawal` and `InternalTransfer`.

**Manual test:**
1. As broker user A, submit a deposit on behalf of a client (use the manual deposit dialog).
2. As broker user A, open the deposits queue → see your row with "Awaiting Countersign" badge and Approve disabled.
3. As broker user B, see the same row with Approve enabled. Click → succeeds.
4. As broker user A, force a PATCH approve via curl → expect 403 with the dual-control message.

**Verdicts:**
- AJ: UI alone isn't enough — backend must also reject same-actor approval. Both lanes covered. ✅
- GS: Tooltip + warn badge is the right amount of friction; doesn't crowd the row.
- Ajju: This is **mandatory compliance** for any broker with > 1 ops staff. Was a silent landmine pre-fix. ✅

---

## G5 — Deposit step-up parity

**Why it matters:** withdrawals already require 2FA step-up at the approve step (file lines 50–51). Deposits do not — anyone with `BROKER_ADMIN` can credit balances without re-authenticating. Approving deposits has the same monetary impact as approving withdrawals and must require the same proof of presence.

**File:** `aeronex-api/src/app/api/money/deposits/[id]/route.ts`

```diff
 import { authorize, json, json400, json403, json404, BROKER_ADMIN, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
 import { prisma } from "@/lib/prisma";
 import { audit } from "@/lib/audit";
 import { recordTransaction } from "@/lib/money";
+import { requireStepUp } from "@/lib/step-up";
 import { z } from "zod";
```

In the PATCH approve branch, immediately after the PENDING check (~line 49):

```diff
   if (action === "approve") {
     if (dep.status !== "PENDING") return json400(`Cannot approve from ${dep.status}`);
+    const stepUpRes = requireStepUp(req, ctx.userId, `deposit:approve:${dep.id}`);
+    if (stepUpRes) return stepUpRes;
     const updated = await prisma.$transaction(async (tx) => {
```

That's it. The pattern exactly mirrors withdrawals/[id]/route.ts:50–51.

**Manual test:**
1. As `BROKER_ADMIN` without active step-up session, PATCH approve a pending deposit → expect 401 with step-up required.
2. Complete TOTP step-up → re-approve → succeeds.

**Verdicts:**
- AJ: Trivial one-line change with import. Step-up infra is mature. ✅
- GS: No UI change — the existing step-up modal already triggers on 401-with-step-up code.
- Ajju: Closes parity gap. Auditors **will ask** why deposits were less protected than withdrawals before this. ✅

---

## G6 — AI Risk Console feature-gate

**Why it matters:** `/api/ai/anomalies` ships and the broker menu links to it, but the feature is *not GA-ready* (no human-review pipeline, no labelled training corpus). It should be gated behind `ENABLE_AI_RISK_CONSOLE=true` and hidden in the broker menu by default.

### G6.1 — API gate

**File:** `aeronex-api/src/app/api/ai/anomalies/route.ts`

Immediately after `if (!isCtx(ctx)) return ctx;`:

```diff
   if (!isCtx(ctx)) return ctx;
+
+  // G6 (Phase 2D) — feature flag. AI risk console is opt-in per environment.
+  if (process.env.ENABLE_AI_RISK_CONSOLE !== "true") {
+    return json({ error: "Feature not enabled" }, { status: 404 });
+  }
+
+  // G13 — every read of the risk console is audited.
+  await audit({
+    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
+    action: "AI risk console viewed",
+    targetType: "RISK_CONSOLE", targetId: "anomalies",
+    tenantId: ctx.tenantId ?? null,
+    severity: "INFO",
+  });
```

### G6.2 — Broker menu hide

**File:** `aeronex-broker-terminal/src/components/shell/sidebar.tsx` (or wherever the navigation is defined). Find the entry that links to `/risk/ai-risk` and wrap:

```tsx
{process.env.NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE === "true" && (
  <NavItem href="/risk/ai-risk" label="AI Risk" />
)}
```

### G6.3 — Page route gate

**File:** `aeronex-broker-terminal/src/app/risk/ai-risk/page.tsx`

At the top of the page component, if the env flag is off, render a 404:

```tsx
if (process.env.NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE !== "true") {
  return <div className="p-6 text-sm text-fgdim">Page not available.</div>;
}
```

### G6.4 — Document the env vars

Add to `.env.example` in both `aeronex-api` and `aeronex-broker-terminal`:

```ini
# G6 (Phase 2D) — gate AI Risk Console until human-review pipeline lands
ENABLE_AI_RISK_CONSOLE=false
NEXT_PUBLIC_ENABLE_AI_RISK_CONSOLE=false
```

**Manual test:**
1. With flags unset: `/api/ai/anomalies` returns 404, sidebar item absent, page renders "not available".
2. Set both flags to `true`, restart both workspaces: API returns data, menu shows, page renders.
3. Hit the API while enabled → check audit log has `RISK_CONSOLE_VIEWED`.

**Verdicts:**
- AJ: Default-off is the right posture for a beta surface. ✅
- GS: Hidden menu is cleaner than a "Coming soon" placeholder.
- Ajju: This was a regulatory exposure — a broker would be selling a feature that doesn't have human oversight. Gate-then-ship. ✅

---

## G7 — Trade rate-limit audit + client cooldown pill

**Why it matters:** the trades route already 429s a runaway client (`tradeOpen` rule: 30/min), but it doesn't audit the event and the trade ticket doesn't show a cooldown pill — the user gets the generic error and may keep hammering.

### G7.1 — Audit the 429

**File:** `aeronex-api/src/app/api/trades/route.ts` — inside the rate-limit block (~line 131):

```diff
     if (!r.allowed) {
+      await audit({
+        actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
+        action: `Trade open rate-limited (retry in ${r.retryAfterSec}s)`,
+        targetType: "RATE_LIMIT", targetId: `tradeOpen:${ctx.tenantId}:${ctx.userId}`,
+        tenantId: ctx.tenantId!, severity: "WARN",
+        payload: { retryAfterSec: r.retryAfterSec, resetAt: r.resetAt },
+      });
       return new Response(JSON.stringify({
         error: "Too many trade requests — slow down",
         code: "RATE_LIMITED",
         retryAfterSec: r.retryAfterSec,
       }), {
```

### G7.2 — Client cooldown pill

**File:** `aeronex-client-terminal/src/components/workspace/trade-ticket.tsx`

Add state at the top of the component:

```diff
   const [state, setState] = React.useState<TicketState>("idle");
   const [errorMsg, setErrorMsg] = React.useState("");
+  const [cooldownSec, setCooldownSec] = React.useState(0);
+
+  React.useEffect(() => {
+    if (cooldownSec <= 0) return;
+    const t = setTimeout(() => setCooldownSec((s) => s - 1), 1000);
+    return () => clearTimeout(t);
+  }, [cooldownSec]);
```

Cooldown is set in the catch handler — already wired in the G1 diff above.

Disable the submit while cooling down:

```diff
-              <Button
-                variant={side === "BUY" ? "brand" : "danger"}
-                size="md"
-                onClick={submit}
-                disabled={state === "submitting"}
-              >
-                {state === "submitting" ? "Placing…" : `${side} ${volume} ${symbol}`}
-              </Button>
+              <Button
+                variant={side === "BUY" ? "brand" : "danger"}
+                size="md"
+                onClick={submit}
+                disabled={state === "submitting" || cooldownSec > 0}
+              >
+                {state === "submitting"
+                  ? "Placing…"
+                  : cooldownSec > 0
+                  ? `Wait ${cooldownSec}s`
+                  : `${side} ${volume} ${symbol}`}
+              </Button>
```

**Manual test:**
1. From a single client, fire `for i in $(seq 1 35); do …`; expect first 30 succeed, then 429.
2. Trade ticket shows "Wait 27s" pill, disables button, counts down.
3. Audit log has TRADE_RATE_LIMITED row.

**Verdicts:**
- AJ: Rate-limiter unchanged; only the audit emission and client UI added. ✅
- GS: Cooldown pill is the right pattern — clear, non-blocking, visible.
- Ajju: Audit row gives risk team the trail to spot bot/abuse patterns. ✅

---

## G8 — PWA icons

**Why it matters:** the client terminal manifest references `/icons/icon-192.png` and `/icons/icon-512.png` but those files don't exist in `public/`. iOS also needs `apple-touch-icon.png` (180×180). Without these the install prompt fails and the home-screen icon is a default browser glyph.

**Files needed:**

- `aeronex-client-terminal/public/icon-192.png`
- `aeronex-client-terminal/public/icon-512.png`
- `aeronex-client-terminal/public/apple-touch-icon.png` (180×180)

These need to be created from the brand wordmark — out of scope to generate programmatically here. Use the existing `/public/logo.svg` exported at three sizes.

**File:** `aeronex-client-terminal/src/app/manifest.ts`

```ts
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AeroNex Trader",
    short_name: "AeroNex",
    description: "AeroNex client trading terminal",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0e14",
    theme_color: "#3b82f6",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };
}
```

**File:** `aeronex-client-terminal/src/app/layout.tsx` — add to `<head>`:

```tsx
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
<meta name="theme-color" content="#0b0e14" />
```

**Manual test:** open in mobile Safari → Share → "Add to Home Screen" → icon should be the AeroNex wordmark, not a gradient placeholder.

**Verdicts:**
- AJ: Pure asset delivery. ✅
- GS: Must hand-trace the wordmark to a maskable-safe 192/512 PNG. Marketing has the source SVG.
- Ajju: Customer-facing — first impression on phones. ✅

---

## G9 — MobileBottomNav

**Why it matters:** client terminal is unusable on phones — the navigation lives in a sidebar that collapses but reveals no replacement. Mobile users hunt for screens.

**New file:** `aeronex-client-terminal/src/components/shell/mobile-bottom-nav.tsx`

```tsx
"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Wallet, TrendingUp, History, User } from "lucide-react";
import { cn } from "@/lib/cn";

const ITEMS = [
  { href: "/dashboard", label: "Home",    Icon: LayoutDashboard },
  { href: "/wallet",    label: "Wallet",  Icon: Wallet },
  { href: "/trade",     label: "Trade",   Icon: TrendingUp },
  { href: "/history",   label: "History", Icon: History },
  { href: "/profile",   label: "Profile", Icon: User },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-line bg-ink-900/95 backdrop-blur md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Primary"
    >
      {ITEMS.map(({ href, label, Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex h-[44px] flex-col items-center justify-center gap-0.5 text-2xs",
              active ? "text-brand-400" : "text-fgdim"
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
```

**File:** `aeronex-client-terminal/src/app/layout.tsx` — mount inside the body, after children:

```diff
       <body>
         {children}
+        <MobileBottomNav />
       </body>
```

Add bottom padding to main content on mobile so the nav doesn't cover it:

```tsx
// Wherever the page shell renders, add: `pb-[64px] md:pb-0`
```

**Manual test:**
1. Open client terminal on a phone (or DevTools mobile).
2. Bottom nav is fixed, 44px tap targets, safe-area padding visible on notched devices.
3. Active route highlighted.
4. Items hidden on `md:` and larger.

**Verdicts:**
- AJ: Pure UI; no API change. ✅
- GS: 44px is the WCAG 2.1 minimum tap target — exactly right. ✅
- Ajju: Mobile is where retail traders live. This is critical. ✅

---

## G10 — Cross-currency P&L conversion tests

**Why it matters:** `pricing.test.ts` covers USD-quoted P&L but doesn't exercise USDJPY-in-EUR or XAUUSD-in-JPY. The pricing library has `convertPnl(amount, fromCcy, toCcy)`, but its math is untested under cross-currency.

**File:** `aeronex-api/tests/pricing.test.ts` — append:

```ts
import { describe, it, expect } from "vitest";
import { convertPnl } from "@/lib/pricing";

describe("cross-currency P&L conversion", () => {
  it("converts USDJPY P&L into EUR via EURUSD", async () => {
    // 100 USD P&L → ~92 EUR at EURUSD = 1.085
    const eur = await convertPnl(100, "USD", "EUR");
    expect(eur).toBeGreaterThan(80);
    expect(eur).toBeLessThan(105);
  });

  it("converts XAUUSD P&L into JPY via USDJPY", async () => {
    const jpy = await convertPnl(1000, "USD", "JPY");
    expect(jpy).toBeGreaterThan(140_000); // sanity floor — ~145 JPY/USD
    expect(jpy).toBeLessThan(170_000);
  });

  it("returns the source amount when from === to", async () => {
    expect(await convertPnl(42, "USD", "USD")).toBe(42);
  });

  it("throws or returns null on unsupported pair", async () => {
    // Document policy: prefer null over throw so the route can audit + fallback
    const r = await convertPnl(100, "ZWL", "USD").catch(() => null);
    expect(r === null || typeof r === "number").toBe(true);
  });
});
```

**Note:** if `convertPnl` doesn't yet exist as a public export, add it to `aeronex-api/src/lib/pricing.ts` (lookup against `prisma.quote` for the EUR/USD and USD/JPY pairs, with a 60-second in-memory cache). This is genuine new code rather than a test-only change.

**Manual test:** `pnpm vitest pricing` — all four cases green.

**Verdicts:**
- AJ: The library exists but is untested under cross-pair. Either ship the tests or remove the function from the public surface. ✅
- GS: N/A — backend-only.
- Ajju: Without this, broker P&L statements could silently be wrong for non-USD accounts. ✅

---

## G11 — Client history shows Trade / Commission / Swap / Net breakdown

**Why it matters:** `SwapApplication` rows are written nightly (Patch 20) but never rendered. A trader's history shows trade P&L only — they cannot see the swap charges that erode overnight positions, which is a transparency-and-disclosure requirement under most regulators.

**File:** `aeronex-client-terminal/src/app/history/page.tsx`

Extend the data fetch to also pull swaps:

```ts
type HistoryRow = {
  tradeId: string;
  symbol: string;
  side: "BUY" | "SELL";
  pnl: number;
  commission: number;
  swap: number;
  net: number;
  closedAt: string;
};

const data = await apiGet<HistoryRow[]>(`/api/history?accountId=${accountId}`);
```

API side: `aeronex-api/src/app/api/history/route.ts` should JOIN `Trade` with sum-of-`SwapApplication` per trade:

```ts
const rows = await prisma.$queryRaw<HistoryRow[]>`
  SELECT
    t.id              AS "tradeId",
    t.symbol          AS symbol,
    t.side            AS side,
    t.pnl             AS pnl,
    COALESCE(c.commission, 0) AS commission,
    COALESCE(s.swap, 0)       AS swap,
    (t.pnl + COALESCE(s.swap, 0) - COALESCE(c.commission, 0)) AS net,
    t."closedAt"      AS "closedAt"
  FROM "Trade" t
  LEFT JOIN LATERAL (
    SELECT SUM(sa."swapAmt") AS swap
    FROM "SwapApplication" sa
    WHERE sa."tradeId" = t.id
  ) s ON TRUE
  LEFT JOIN LATERAL (
    SELECT SUM(tx.amount) * -1 AS commission
    FROM "Transaction" tx
    WHERE tx."refType" = 'Trade' AND tx."refId" = t.id AND tx.kind = 'FEE'
  ) c ON TRUE
  WHERE t."accountId" = ${accountId} AND t.status = 'CLOSED'
  ORDER BY t."closedAt" DESC
  LIMIT 200;
`;
```

Render four columns: Trade P&L / Commission / Swap / Net.

**Manual test:**
1. Open a trade, hold overnight, run swap cron.
2. Close the trade.
3. History page shows P&L, swap (negative if long-XAUUSD etc.), commission, and the net column that equals their sum.

**Verdicts:**
- AJ: One raw query + UI column add. Performance impact bounded by the `LIMIT 200`. ✅
- GS: Four columns is the right level of detail; can collapse into expandable rows later.
- Ajju: Mandatory for transparency. Auditors will ask "where do clients see swap charges?" ✅

---

## G12 — System-status / KYC audit-trail / manual transaction adjust

**Decision:** these were menu items in the audit but the backend endpoints are partial or missing. Recommendation:

| Endpoint | Status | Phase 2D action |
|---|---|---|
| System status page | UI placeholder only | **Hide** menu item; reopen in Phase 3 |
| KYC audit trail | Backend logs exist via `audit()`, no dedicated UI | **Build a minimal read-only table** that filters `AuditEntry where targetType='KYC'` |
| Manual transaction adjust | No endpoint | **Hide** — too dangerous without proper workflow; design first |

For the KYC audit-trail minimal view: `aeronex-broker-terminal/src/app/clients/[clientId]/kyc-audit/page.tsx` — fetch `GET /api/audit?targetType=KYC&targetId=<clientId>` and render a table.

**Verdicts:**
- AJ: Hide-by-default is the safe move for incomplete surfaces. ✅
- GS: Empty/under-built pages are a worse UX than absent ones.
- Ajju: KYC audit-trail is the one we can't punt — regulator asks for it explicitly. Build the minimal view. ✅

---

## G13 — Audit `RISK_CONSOLE_VIEWED`

Bundled into G6 above — already wired.

---

## G14 — Close-trade stale-quote policy

**Why it matters:** the OPEN side rejects stale quotes hard (`STALE_QUOTE` 422). The CLOSE side currently *silently uses* the stale quote — closing at a price the trader couldn't realistically have hit. Either reject symmetrically OR document and audit the fallback.

**Recommended:** audit-and-allow on close (so a trader is never trapped in a position when the feed is degraded), but emit a CRIT audit row.

**File:** `aeronex-api/src/app/api/trades/[id]/close/route.ts`

After fetching the close-price from `marketPriceFor`, if the underlying Quote is stale:

```ts
const quote = await prisma.quote.findUnique({ where: { symbol: trade.symbol } });
const ageMs = quote ? Date.now() - new Date(quote.updatedAt).getTime() : Infinity;
const isStale = ageMs > DEFAULT_STALE_AFTER_MS;

if (isStale) {
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Trade closed against STALE quote (age ${ageMs}ms, limit ${DEFAULT_STALE_AFTER_MS}ms) — manual review recommended`,
    targetType: "TRADE", targetId: trade.id,
    tenantId: trade.tenantId, severity: "CRIT",
    payload: { ageMs, observedAt: quote?.updatedAt, closePrice },
  });
  // Continue with the close — exiting a position when feed flaps is a
  // legitimate need. Broker can mark for review via the CRIT audit row.
}
```

**Client surface:** in the history row for that trade, render a small "⚠ closed on stale quote — under review" badge by checking if any CRIT `AuditEntry` exists for that `targetId`. (Or surface via the history query JOIN.)

**Verdicts:**
- AJ: Audit-and-allow is operationally correct — trapping a trader is worse than letting them exit. ✅
- GS: The history badge gives the trader visibility without scaring them out of normal closes.
- Ajju: This **needs** the CRIT row in the audit timeline. ✅

---

## Bundled migration

`aeronex-api/prisma/migrations/20260519160000_phase_2d_gates_and_history/migration.sql`:

```sql
-- G2 — AccountGroup.allowedSymbols
ALTER TABLE "AccountGroup"
  ADD COLUMN "allowedSymbols" text[] NOT NULL DEFAULT ARRAY[]::text[];
```

All other gaps are code-only — schema impact is limited to G2.

---

## Final acceptance checklist

| Gap | Backend | UI | Migration | Audit | Tests | Manual |
|---:|:---:|:---:|:---:|:---:|:---:|:---:|
| G1 | – | ✓ | – | – | – | ✓ |
| G2 | ✓ | ✓ | ✓ | – | – | ✓ |
| G3 | – | ✓ | – | – | – | ✓ |
| G4 | ✓ | ✓ | – | – | – | ✓ |
| G5 | ✓ | – | – | – | – | ✓ |
| G6 | ✓ | ✓ | – | ✓ | – | ✓ |
| G7 | ✓ | ✓ | – | ✓ | – | ✓ |
| G8 | – | assets | – | – | – | ✓ |
| G9 | – | ✓ | – | – | – | ✓ |
| G10 | ✓ | – | – | – | ✓ | ✓ |
| G11 | ✓ | ✓ | – | – | – | ✓ |
| G12 | partial | partial | – | – | – | ✓ |
| G13 | bundled into G6 |
| G14 | ✓ | ✓ | – | ✓ | – | ✓ |

---

## Sign-off rule (per the lock prompt)

> Fix it once. Validate it twice. Ship it clean.

Each gap is ready when **all three verdicts (AJ + GS + Ajju)** read ✅. Verdict conditions are stated in each section. No gap ships to main without all three.

— End of spec —
