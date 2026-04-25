# Surgical UI Fixes Applied — 2026-04-25

## Files Modified
1. `aeronex-infraos/src/app/page.tsx`
   - Removed import of `summary, tenants, incidents, securityEvents, audit` from `@/lib/mock-data`.
   - Added local `EMPTY_SUMMARY` zero-state object.
   - Replaced `?? mockSummary/Tenants/Incidents/Audit` with `?? EMPTY_SUMMARY` / `?? []`.
   - Replaced inline `mockSecurityEvents.slice(0,5)` block with truthful "Awaiting security events feed." card body (honors `SYNTHETIC_PANELS_HIDDEN`).

2. `aeronex-infraos/src/app/activity/page.tsx`
   - Removed `audit as mockAudit` import.
   - Changed `data ?? mockAudit` → `data ?? []`.

3. `aeronex-infraos/src/app/operations/quick-actions/page.tsx`
   - Removed `tenants as mockTenants` import.
   - Changed `apiTenants ?? mockTenants` → `apiTenants ?? []`.
   - Added `aria-label="Target tenant"` and `title="Target tenant"` to the tenant `<select>` (fixes a11y/lint compile warning).

4. `aeronex-infraos/src/app/trading/health/page.tsx`
   - Removed `services as mockServices, incidents as mockIncidents` import.
   - Changed `?? mockServices` / `?? mockIncidents` → `?? []`.
   - Made `score` nullable; added `Math.max(1, …)` guard; "Awaiting telemetry" badge when no data.

5. `aeronex-broker-terminal/src/app/page.tsx`
   - Removed `marginAlerts, lpBridges, auditEntries, summary` mock imports.
   - Replaced `: mockSummary` ternary with explicit zero-summary.
   - Removed dead `?? mockMarginAlerts`, `?? mockLpBridges`, `?? mockAuditEntries` (each was unreachable since the left side is always an array).

6. `aeronex-broker-terminal/src/app/risk/margin/page.tsx`
   - Removed `marginAlerts as mockMarginAlerts` import.
   - Removed dead `?? mockMarginAlerts`.

7. `aeronex-broker-terminal/src/app/risk/anomalies/page.tsx`
   - Removed entire 4-row `MOCK` constant.
   - Changed `resp?.anomalies ?? MOCK` → `resp?.anomalies ?? []`.

## Files Not Touched (intentional)
- `aeronex-infraos/src/lib/mock-data.ts` and `aeronex-broker-terminal/src/lib/mock-data.ts` retained because remaining listing pages still import them for full-page fallback. Those pages work today because API is up; full removal is queued for the next coordinated sweep.
- `<img>` tags in `security/my-account/page.tsx` and `config/templates/branding/page.tsx` retained — they render dynamic data-URLs / user-uploaded previews where `<img>` is the correct primitive.

## Verification
- TypeScript / ESLint: only pre-existing `<img>` lint hints remain.
- `next build` succeeded for both InfraOS and Broker terminals.
- `pm2 reload` returned without crash.
