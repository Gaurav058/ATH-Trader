# AeroNex Account Isolation — Truth Report

**Date:** 2026-04-20  
**Auditor:** Claude Opus 4.6  
**Scope:** Account-level data isolation across API layer and Client Terminal  
**Verdict:** PASS FOR STAGING UAT

---

## Section 1 — Audit Summary

This report documents the findings and fixes from a critical business-logic correction ensuring that each trading account under a client operates as a fully isolated ledger. The audit covered all API routes serving financial data and all Client Terminal pages/components that consume that data.

**Core principle enforced:** Every query for trades, transactions, deposits, withdrawals, and transfers must be scoped to a specific `accountId` — never aggregated at the user level without explicit intent (e.g. portfolio overview).

---

## Section 2 — API Layer Fixes (4 routes)

### 2.1 `/api/transactions/route.ts` — GET
**Before:** CLIENT realm users could query any tenant transaction.  
**After:** Added CLIENT realm guard — looks up client by email, retrieves their accountIds, restricts queries to those accounts. Returns `json400("Account not found")` if a client requests an account they don't own.

### 2.2 `/api/money/deposits/route.ts` — GET
**Before:** CLIENT realm users could list deposits for any account in the tenant.  
**After:** Same CLIENT realm guard pattern. Ownership verified before returning results.

### 2.3 `/api/money/withdrawals/route.ts` — GET
**Before:** `accountId` query param was not even accepted. CLIENT realm users saw all tenant withdrawals.  
**After:** Added `accountId` query param support. Added CLIENT realm guard with account ownership check.

### 2.4 `/api/money/transfers/route.ts` — GET
**Before:** `accountId` query param was not accepted. CLIENT realm users saw all tenant transfers.  
**After:** Added `accountId` query param support. CLIENT realm filter uses `OR` clause — a transfer is visible if the client owns either the `fromAccountId` or `toAccountId`.

### Already correct:
- `/api/trades/route.ts` — GET already accepts `accountId` filter and has CLIENT realm email-based filtering.
- `/api/trades/route.ts` — POST correctly requires and validates `accountId`.
- All POST routes for deposits, withdrawals, transfers validate account ownership before creating records.

---

## Section 3 — Client Terminal Fixes (8 components)

### 3.1 `components/workspace/bottom-tabs.tsx`
**Before:** 4 API calls fetched ALL trades/transactions for the user without accountId.  
**After:** All 4 data calls (positions, orders, history, transactions) now include `&accountId=${account}` from `useShell()`. Notices endpoint correctly remains unscoped (notices are user-level, not account-level).

### 3.2 `app/positions/page.tsx`
**Before:** Trades fetch (`/api/trades?status=OPEN`) had no accountId. Floating P/L poll (`/api/trades/floating-pnl`) had no accountId.  
**After:** Both calls now include `accountId` from shell context. The `useEffect` dependency array updated to re-poll when account changes. Transaction fetch was already correct (used `selectedAccount.id`).

### 3.3 `app/orders/page.tsx`
**Before:** Trades fetch used no accountId filter.  
**After:** Uses `URLSearchParams` to build query with both status filter and `accountId` from `useShell()`. Re-fetches when account changes.

### 3.4 `app/history/page.tsx`
**Before:** `/api/trades?status=CLOSED` with no accountId.  
**After:** Now includes `&accountId=${account}` from shell context.

### 3.5 `app/transactions/page.tsx`
**Before:** `/api/transactions` with only `kind` and `limit` params — no account scoping.  
**After:** Uses `URLSearchParams` with `accountId` from `useShell()`. Re-fetches when account changes.

### 3.6 `app/funds/history/page.tsx`
**Before:** `/api/transactions?limit=200` with no account scoping.  
**After:** Includes `accountId` from shell context. Re-fetches on account change.

### 3.7 `app/funds/reports/page.tsx`
**Before:** `/api/transactions?limit=500` with no account scoping.  
**After:** Includes `accountId` from shell context. Re-fetches on account change.

### 3.8 `app/accounts/performance/page.tsx`
**Decision:** Left as portfolio-level view. This page intentionally aggregates across ALL client accounts to show overall performance (total equity, win/loss, net deposits). The API-side CLIENT realm filter already prevents cross-client data leakage. This is correct for a "performance dashboard" use case.

---

## Section 4 — Broker-Controlled Settings (removed from client)

### 4.1 Position Mode (HEDGING / NETTING)
**Before:** `setPositionMode` was exposed in `ShellProvider` context. Client could toggle freely via `settings/preferences/page.tsx` using a `Seg` toggle control.  
**After:**
- `shell-context.tsx`: `setPositionMode` removed from the `Ctx` type and provider value. Internal state renamed to `setPositionModeInternal`. Added `useEffect` to fetch `positionMode` from `/api/accounts/${account}` — reads broker-configured value, defaults to HEDGING.
- `settings/preferences/page.tsx`: Interactive `Seg` toggle replaced with read-only `Badge` display. Added explanatory text: "This setting is managed by your broker and cannot be changed here."

### 4.2 Leverage
**Already correct:** `app/accounts/leverage/page.tsx` displays leverage as read-only with the message "Clients cannot self-adjust leverage or trading group. Open a support ticket..." and a "Request Change" button linking to support tickets.

### 4.3 Hedging Mode
**Already correct:** No separate hedging toggle exists outside of positionMode (fixed above).

---

## Section 5 — Verification Matrix

| Component | accountId scoped? | Broker controls read-only? | Status |
|---|---|---|---|
| bottom-tabs.tsx (positions) | YES | n/a | FIXED |
| bottom-tabs.tsx (orders) | YES | n/a | FIXED |
| bottom-tabs.tsx (history) | YES | n/a | FIXED |
| bottom-tabs.tsx (transactions) | YES | n/a | FIXED |
| bottom-tabs.tsx (notices) | N/A (user-level) | n/a | CORRECT |
| positions/page.tsx (trades) | YES | n/a | FIXED |
| positions/page.tsx (floating-pnl) | YES | n/a | FIXED |
| orders/page.tsx | YES | n/a | FIXED |
| history/page.tsx | YES | n/a | FIXED |
| transactions/page.tsx | YES | n/a | FIXED |
| funds/history/page.tsx | YES | n/a | FIXED |
| funds/reports/page.tsx | YES | n/a | FIXED |
| accounts/performance/page.tsx | Portfolio view (correct) | n/a | CORRECT |
| settings/preferences — positionMode | n/a | YES (read-only badge) | FIXED |
| accounts/leverage/page.tsx | n/a | YES (already read-only) | CORRECT |
| API: /api/transactions GET | YES (CLIENT realm guard) | n/a | FIXED |
| API: /api/money/deposits GET | YES (CLIENT realm guard) | n/a | FIXED |
| API: /api/money/withdrawals GET | YES (CLIENT realm guard) | n/a | FIXED |
| API: /api/money/transfers GET | YES (CLIENT realm guard) | n/a | FIXED |
| API: /api/trades GET | YES (already had filter) | n/a | CORRECT |

---

## Section 6 — Remaining Items & Recommendations

### Schema gap: `positionMode` field
The Prisma schema does not yet have a `positionMode` column on the Account model. The shell-context fetch gracefully handles this (defaults to HEDGING when the field is absent). When this field is added to the schema and exposed via the API, the Client Terminal will automatically pick it up.

### Recommendation: Add `positionMode` to Prisma schema
```prisma
model Account {
  // ... existing fields
  positionMode  String  @default("HEDGING") // "HEDGING" | "NETTING"
}
```
Then expose it in the `/api/accounts/[id]` route response and add a Broker OS control to toggle it per-account.

### Recommendation: Server-side enforcement of account isolation
The current CLIENT realm guard pattern (lookup client by email → get accountIds → filter) is repeated across 4 routes. Consider extracting this into a shared middleware or helper function in `@/lib/rbac` to reduce duplication and ensure consistency.

### Note on runtime validation
Runtime validation was not possible in this environment due to missing PostgreSQL, blocked npm registry, and platform binary mismatches (Windows Prisma engine on Linux sandbox). All fixes are code-level verified by pattern analysis. Full integration testing is required in the staging environment.

---

**Verdict: PASS FOR STAGING UAT**

All identified account-isolation violations have been corrected at both the API layer and Client Terminal layer. Broker-controlled settings (positionMode, leverage) are now read-only in the Client Terminal. The codebase is ready for staging UAT with the caveat that runtime integration testing must confirm the fixes work end-to-end with a live database.
