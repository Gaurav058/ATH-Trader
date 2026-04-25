# Critical Bug vs Deferred Matrix

**Date:** 2026-04-25
**Filter applied:** correctness / security / data-integrity / auth issues are P0/P1 critical bug fixes. Everything else is deferred or requires unfreeze.

## A. Critical bugs (P0/P1) — open

| ID | Bug | Severity | File / module | Root cause | Surgical fix |
|---|---|---|---|---|---|
| — | None identified at lock | — | — | — | — |

No P0/P1 bugs are open against the locked baseline.

## B. Closed in pre-lock + GTM closure passes (for reference)

| ID | Bug | Closed in | Verification |
|---|---|---|---|
| Cosmetic uptime fallback | Dashboard rendered mock 99.x% when /api/services empty | FINAL_GTM_CLOSURE | mock import removed, empty state truthful |
| Missing admin MFA reset | Brokers had no in-app path | FINAL_GTM_CLOSURE | endpoint + UI shipped, CRIT audited |
| Missing admin session revoke | Brokers had no in-app path | FINAL_GTM_CLOSURE | endpoint + UI shipped, CRIT audited |
| Missing master controls UI | 8 switches lacked dedicated page | FINAL_GTM_CLOSURE | `/config/master-controls` shipped |
| Missing clear-symbol-cache | Operational shortcut absent | FINAL_GTM_CLOSURE | smart action added (INFO) |
| Missing tenant-level invalidate sessions | Operational shortcut absent | FINAL_GTM_CLOSURE | smart action added (CRIT) |
| Cosmetic `services.uptime30` | Field mis-typed as percentage | LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT | patched to null when no telemetry |
| Login flows broken on localhost | Cookie/CSRF mismatch | BROKER_INFRA_LOGIN_DIAGNOSIS / ALL_PORTALS_LOCALHOST_RETEST | All 3 portals login pass |
| 2FA bypass scope | Required clear documentation of localhost-only scope | LOCAL_2FA_BYPASS_VALIDATION | scoped to API process + localhost host check |

## C. Deferred items (governance / post-lock)

| Item | Classification | Justification |
|---|---|---|
| Re-acceptance on Terms version change | DEFERRED GOVERNANCE ITEM | No version change in scope at lock. |
| Consolidated "recent operational errors" view | DEFERRED GOVERNANCE ITEM | `/audit`, `/activity`, `/incidents` cover the need; consolidation is convenience polish. |
| Image element migration to `<Image />` | DEFERRED COSMETIC | ESLint warnings only; no runtime impact. |
| `aeronex-infraos/src/lib/mock-data.ts` file deletion | DEFERRED COSMETIC | File is no longer imported; deletion is hygiene, not correctness. |
| Localhost test password rotation | DEPLOYMENT TASK | Rotate `ChangeMe-*-99!` before any external exposure. Tracked under deployment runbook. |

## D. Items that require explicit unfreeze

| Item | Reason |
|---|---|
| Deeper AI/risk-engine modeling | New scope beyond locked baseline |
| Multi-PSP / additional payment provider integrations | New scope |
| Additional market data providers in PROD | Violates Twelve-only PROD law unless law itself is amended |
| New flagship modules (e.g. social trading, marketplace) | New scope |
| Major UX redesign | New scope |
| Schema migrations beyond critical bug fix | New scope |

## Summary
- 0 open critical bugs.
- All recently closed bugs are validated and recorded in the FINAL_GTM_CLOSURE pack.
- Deferred items are documented and explicitly classified.
- Anything beyond the four allowed buckets (deployment / documentation / release governance / critical bug fix) requires explicit unfreeze.
