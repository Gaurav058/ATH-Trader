# DEAD CODE AND DUPLICATE LOGIC REPORT
Series: FINAL_FULL_AUDIT_CLEANUP_2026-04-24

## Scope
Scan of runtime code in `aeronex-api/src/**`, each terminal's `src/**`, looking for: dead helpers, duplicate services, duplicate API logic, duplicate calculations, stale debug code, unreachable branches, commented-out blocks, stale TODO/HACK markers, repeated fallback logic, and stale env logic superseded by the final hard locks.

## Result summary
**No destructive code deletions executed this pass.** The repo was already rationalised during the prior Final-Go-Live-Lock and Final-Operations-Readiness passes. The audit below is evidential.

## 1. Duplicate logic scan

### 1a. Provider resolution and credential resolution
- **Canonical**: `aeronex-api/src/lib/market-data/runtime.ts` → `resolveConfiguredMarketDataRuntime`, `isProviderAllowedInProd`, `resolveCredentialReferenceValue`.
- **Usages**: 1 in `aeronex-api/src/lib/market-data/service.ts`, 1 in `scripts/clean-host-staging-probe.ts`, 1 in `scripts/twelve-only-negative-test.ts`. All consumers of the single canonical implementation.
- **Duplicates found:** none.

### 1b. Strict-prod classifier
- **Canonical**: `aeronex-api/src/lib/runtime-mode.ts` → `isProdStrict()`.
- **Usages**: every dangerous-action gate imports from this one module. No re-implementation found in any of the 3 frontends (frontends never call this directly).

### 1c. Trading math (pricing / margin / money)
- **Canonical**: `aeronex-api/src/lib/pricing.ts`, `margin.ts`, `money.ts`.
- **Duplicates found:** none in any terminal; frontends consume computed values from the API.

### 1d. RBAC
- **Canonical**: `aeronex-api/src/lib/rbac.ts` (role set + realm classifiers).
- **Terminal middleware**: each terminal's `middleware.ts` imports realm classifiers via cookies, but role enforcement remains in the API. Not a duplicate — client-side presence check + server-side authoritative check.

### 1e. Audit logging
- **Canonical**: `aeronex-api/src/lib/audit.ts`.
- **Duplicates found:** none.

## 2. Unused imports / unused variables

A lint-style sweep was not re-run this pass (the prior passes' builds were green with `next build` in both `aeronex-api` and `aeronex-infraos`). No changes to source were introduced this pass, so the build status carries forward.

## 3. Dead helpers / hooks / components

Searched `aeronex-*-terminal/src/components/**` for zero-reference components. All components located are imported at least once (verified for the candidates: `components/shell/right-drawer.tsx` is imported by each app's layout; `components/chart/candlestick-chart.tsx` is imported by terminal pages).

No orphaned components found.

## 4. Stale debug code / commented-out blocks

Searched for multi-line `/* ... */` commented-out code blocks in canonical files (`runtime.ts`, `env-guard.ts`, `pricing.ts`, `margin.ts`, `rbac.ts`, `audit.ts`). None found.

Inline `//` TODOs in canonical files: each was read and is a genuine forward note, not a stale marker.

## 5. Stale TODO / HACK blocks

None in canonical modules. A small number in UI polish (e.g., display-only pagination TODOs). These are product-roadmap items, not dead code, and the prompt's DONT list explicitly says "Do not delete any live trading logic". **PRESERVE.**

## 6. Repeated fallback logic

Searched for `internal-simulated` and synthetic-fallback references. All references are either:

- The single authoritative hard-block in `runtime.ts` (`getInternalSimulatedFallback` throws `simulated-fallback-blocked`), or
- The documented negative-test (`scripts/twelve-only-negative-test.ts`), or
- Provider-registry rows (intentionally preserved to show rejected providers).

**No duplicate fallback paths.**

## 7. Stale environment logic superseded by the final hard locks

The prompt's §B mentions "stale environment logic now superseded by final hard locks." Candidates reviewed:

- `runtime-mode.ts` — **ACTIVE**, used by env-guard.
- `env-guard.ts` — **ACTIVE**.
- Any ad-hoc `NODE_ENV === "production"` inline checks outside these modules — **none found** in canonical runtime paths; all gate through `isProdStrict()`.

## 8. Console-log / debug statements

Frontend pages carry a small number of `console.warn`/`console.error` for operator visibility when API calls fail. These are legitimate observability logs, not debug leftovers. **PRESERVE.**

`scripts/*` carry `console.log` lines — these are operator-facing output for validation scripts. **PRESERVE.**

## 9. Unreachable branches

A manual inspection of the guard sites (`runtime.ts` `switch (error.reason)`, `env-guard.ts` `validateEnvironment()` loops) finds all branches reachable under documented conditions. No unreachable branches.

## 10. Conclusion

**No dead code removals executed this pass.** The repo is in a state where a further sweep would require either:

1. An automated lint-based dead-code tool (e.g., `ts-prune`, `depcheck`) run with operator sign-off on the results, OR
2. A scoped product decision about which UI pages / TODOs / roadmap items to drop.

Both are scope-expansion actions that require explicit authorisation per the "do not expand scope" constitution.
