# Report Archive & Baseline Map

**Date:** 2026-04-25
**Purpose:** Single map of every dated report folder in the workspace, with classification: **CURRENT BASELINE EVIDENCE**, **HISTORICAL — KEEP**, or **ARCHIVE-CANDIDATE**. No destructive action is taken; this is a recommendation map only.

## A. Locked baseline evidence (CURRENT)
These folders are the current source of truth for the locked GTM baseline. They must remain at the workspace root.

| Folder | Verdict file | Decision |
|---|---|---|
| [FINAL_GTM_CLOSURE_2026-04-25/](../FINAL_GTM_CLOSURE_2026-04-25/) | `FINAL_GTM_LOCK_DECISION.md` | **READY TO LOCK** |
| [LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT_2026-04-25/](../LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT_2026-04-25/) | `FINAL_LAUNCH_GRADE_STATUS.md` | **LAUNCH-GRADE RESET COMPLETE** (1 cosmetic fix flagged & resolved) |
| [MASTER_PRELOCK_OPERATIONS_IMPLEMENTATION_2026-04-25/](../MASTER_PRELOCK_OPERATIONS_IMPLEMENTATION_2026-04-25/) | `FINAL_PRELOCK_OPERATIONS_STATUS.md` | **All modules OPERATIONAL** |
| [FINAL_ALL_PORTALS_RECHECK_2026-04-25/](../FINAL_ALL_PORTALS_RECHECK_2026-04-25/) | `FINAL_ALL_PORTALS_STATUS.md` | **ALL PORTALS PASS** |
| [FEED_LP_CONTROL_EXPANSION_2026-04-25/](../FEED_LP_CONTROL_EXPANSION_2026-04-25/) | `FINAL_FEED_LP_CONTROL_STATUS.md` | Feed/LP control expansion complete |

## B. Recent historical chain (KEEP)
Direct precursors to the lock. Required to understand the path to lock; should be retained as audit evidence.

| Folder | Stage |
|---|---|
| [ALL_PORTALS_LOCALHOST_RETEST_2026-04-25/](../ALL_PORTALS_LOCALHOST_RETEST_2026-04-25/) | Portal retest cycle |
| [FINAL_OPERATIONS_READINESS_2026-04-24/](../FINAL_OPERATIONS_READINESS_2026-04-24/) | Operations readiness |
| [FINAL_GO_LIVE_LOCK_2026-04-24/](../FINAL_GO_LIVE_LOCK_2026-04-24/) | Initial go-live lock |
| [FINAL_ZERO_ERROR_VALIDATION_2026-04-24/](../FINAL_ZERO_ERROR_VALIDATION_2026-04-24/) | Zero-error compile pass |
| [FINAL_FULL_AUDIT_CLEANUP_2026-04-24/](../FINAL_FULL_AUDIT_CLEANUP_2026-04-24/) | Cleanup pass |
| [FINAL_INTEGRATION_FIX_2026-04-24/](../FINAL_INTEGRATION_FIX_2026-04-24/) | Integration fixes |
| [BROKER_INFRA_LOGIN_DIAGNOSIS_2026-04-24/](../BROKER_INFRA_LOGIN_DIAGNOSIS_2026-04-24/) | Login diagnosis |
| [LOCAL_AUTH_RESET_2026-04-24/](../LOCAL_AUTH_RESET_2026-04-24/) | Local auth reset |

## C. Earliest discovery (ARCHIVE-CANDIDATE)
Old enough that a future cleanup can move them under `archive/` without losing context. Not deleted.

| Folder | Notes |
|---|---|
| [AUDIT_REPORTS_2026-04-23/](../AUDIT_REPORTS_2026-04-23/) | Initial discovery audit. Superseded by every report after 2026-04-24. |

## D. Loose root files (review)
Free-floating root MD files that pre-date the lock. Status quoted against the lock.

| File | Classification |
|---|---|
| [AERONEX-AUDIT-REPORT.md](../AERONEX-AUDIT-REPORT.md) | Historical — superseded |
| [AERONEX-LIVE-INTEGRATION-GUIDE.md](../AERONEX-LIVE-INTEGRATION-GUIDE.md) | Operational doc — keep |
| [API_INVENTORY.csv](../API_INVENTORY.csv) | Inventory snapshot — keep, reference |
| [ATH_PROJECT_SOURCE_OF_TRUTH_MASTER.md](../ATH_PROJECT_SOURCE_OF_TRUTH_MASTER.md) | Source-of-truth — keep |
| [ATH-CLIENT-TERMINAL-STAGE-FREEZE.md](../ATH-CLIENT-TERMINAL-STAGE-FREEZE.md) | Stage freeze record — keep |
| [FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md](../FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md) | Validation snapshot — keep |
| [FRONTEND-ARCHITECTURE-REPORT.md](../FRONTEND-ARCHITECTURE-REPORT.md) | Architecture doc — keep |
| [LOCAL_2FA_BYPASS_VALIDATION_2026-04-24.md](../LOCAL_2FA_BYPASS_VALIDATION_2026-04-24.md) | Localhost 2FA bypass scope/limit — keep |
| [OVERLAPPING-FIXES-APPLIED.md](../OVERLAPPING-FIXES-APPLIED.md) | Fix log — keep |
| [LAUNCH_GRADE_*.json/log](../) | Probe artefacts — keep with their pass folder |
| [POST_RESET_*.log](../) | Reset artefacts — keep |
| [FEED_LP_MIGRATE.log](../FEED_LP_MIGRATE.log) | Migration log — keep |

## E. Out-of-scope (operational, not reports)
| Path | Status |
|---|---|
| `aeronex-api/` | App — production |
| `aeronex-broker-terminal/` | App — production |
| `aeronex-client-terminal/` | App — production |
| `aeronex-infraos/` | App — production |
| `docs/` | Operational docs — keep |
| `scripts/` | Operational scripts — keep |
| `Caddyfile`, `ecosystem.config.js`, `package.json` | Deployment config — keep |

## Summary
- 5 folders constitute the **locked baseline evidence**.
- 8 folders constitute the **recent historical chain** (keep, do not archive).
- 1 folder (`AUDIT_REPORTS_2026-04-23/`) is an **archive candidate** — recommended move under `archive/` in a future cleanup pass.
- No destructive action is recommended at this time. See [ROOT_REPORT_CLEANUP_RECOMMENDATION.md](ROOT_REPORT_CLEANUP_RECOMMENDATION.md) for an optional cleanup plan that preserves all evidence.
