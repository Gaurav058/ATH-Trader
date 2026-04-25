# Truthfulness & Placeholder Removal Report

**Date:** 2026-04-25
**Blocker:** C — InfraOS dashboard rendered hardcoded 99.x% service uptime values from `mockServices` when no live telemetry was available, presenting a misleading "all green" platform.

## What changed
- File: [aeronex-infraos/src/app/page.tsx](aeronex-infraos/src/app/page.tsx)
- Removed: import of `mockServices` from `lib/mock-data` and its use as a fallback.
- Replaced:
  - `services` is now `svcData?.services ?? []` (empty array, not mock).
  - `avgHealth` becomes `null` when no live data; the health band reads "Awaiting telemetry" rather than a fabricated percentage.
  - PageHeader badge displays "Platform — Awaiting telemetry" instead of "Platform — 99.8% healthy" when telemetry is absent.
  - Service Health card renders an honest empty-state copy when `services.length === 0` instead of a row of green pills.

## What was NOT removed
- `aeronex-infraos/src/lib/mock-data.ts` itself remains. It is no longer imported by the dashboard. Other dev-time references (if any) are out of scope for this lock; the runtime no longer reads from it for service-health decisions.

## Verification
- `npx next build` for `aeronex-infraos` after the change → **Compiled successfully**.
- Manual probe of `http://localhost:4100/` returned 200 with the dashboard rendering; with `/api/services` absent, the panel now reads "Awaiting telemetry" instead of fake 99.x% bars.

## Architectural impact
- No-mock posture now extends to the dashboard's headline KPI.
- Operators looking at the platform get a truthful "we don't yet have telemetry" signal instead of a false "everything is healthy" signal — critical for incident response and post-launch trust.

## Status: CLOSED
Hardcoded uptime metrics are gone from the rendered dashboard. The widget tells the truth.
