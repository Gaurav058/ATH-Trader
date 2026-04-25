# Final Cleanup Delete Matrix

**Date:** 2026-04-25
**Posture:** Evidence-based, non-destructive. **Move-to-archive** preferred over delete.

## SAFE DELETE / SAFE ARCHIVE — already executed this pass

These were transient one-shot artifacts from earlier reset / probe runs. Moved (not deleted) to `archive/transient-logs-2026-04-25/`.

| File | Reason | Action |
|---|---|---|
| `FEED_LP_MIGRATE.log` | one-shot migration log | MOVED → archive |
| `LAUNCH_GRADE_DETAILS.json` | discovery artifact | MOVED → archive |
| `LAUNCH_GRADE_DISCOVERY.json` | discovery artifact | MOVED → archive |
| `LAUNCH_GRADE_PROBE.log` | probe artifact | MOVED → archive |
| `LAUNCH_GRADE_RESET_RUN.log` | run log | MOVED → archive |
| `POST_RESET_DISCOVERY.log` | probe artifact | MOVED → archive |
| `POST_RESET_FEED_STATE.log` | probe artifact | MOVED → archive |

## CONDITIONAL DELETE / CONDITIONAL ARCHIVE — recommend, not yet executed

| Path | Reason | Suggested action |
|---|---|---|
| `AUDIT_REPORTS_2026-04-23/` | superseded by 2026-04-24/25 packs | Move to `reports/archive/` |
| `BROKER_INFRA_LOGIN_DIAGNOSIS_2026-04-24/` | precursor; superseded | Move to `reports/chain/` |
| `LOCAL_AUTH_RESET_2026-04-24/` | precursor; superseded | Move to `reports/chain/` |
| `FINAL_INTEGRATION_FIX_2026-04-24/` | precursor; superseded | Move to `reports/chain/` |
| `FINAL_FULL_AUDIT_CLEANUP_2026-04-24/` | precursor; superseded | Move to `reports/chain/` |
| `FINAL_GO_LIVE_LOCK_2026-04-24/` | precursor; superseded | Move to `reports/chain/` |
| `FINAL_OPERATIONS_READINESS_2026-04-24/` | precursor; superseded | Move to `reports/chain/` |
| `FINAL_ZERO_ERROR_VALIDATION_2026-04-24/` | precursor; superseded | Move to `reports/chain/` |
| `ALL_PORTALS_LOCALHOST_RETEST_2026-04-25/` | precursor of FINAL_ALL_PORTALS_RECHECK | Move to `reports/chain/` |
| `LOCAL_2FA_BYPASS_VALIDATION_2026-04-24.md` | localized note; preserved by content of LOCAL_AUTH_RESET pack | Move to `reports/chain/` |
| `OVERLAPPING-FIXES-APPLIED.md` | early-cycle note | Move to `reports/chain/` |
| `AERONEX-AUDIT-REPORT.md` | pre-baseline | Move to `reports/archive/` |
| `AERONEX-LIVE-INTEGRATION-GUIDE.md` | pre-baseline | Move to `reports/archive/` (or keep if currently referenced) |
| `ATH-CLIENT-TERMINAL-STAGE-FREEZE.md` | superseded by validation reports | Move to `reports/archive/` |
| `FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md` | superseded by FINAL_ALL_PORTALS_RECHECK | Move to `reports/archive/` |
| `FRONTEND-ARCHITECTURE-REPORT.md` | predates current architecture sections in MASTER_MANAGEMENT pack | Move to `reports/archive/` |
| `API_INVENTORY.csv` | superseded by recent inventory in MASTER_MANAGEMENT_*/PLATFORM_SUBMODULE_TREE.md | Move to `reports/archive/` |

## PRESERVE — DO NOT TOUCH

| Path | Reason |
|---|---|
| All four app folders (`aeronex-api`, `aeronex-infraos`, `aeronex-broker-terminal`, `aeronex-client-terminal`) | runtime |
| `Caddyfile`, `ecosystem.config.js`, `package.json`, `package-lock.json`, `.gitignore`, `.editorconfig` | infra/build |
| `README.md`, `ATH_PROJECT_SOURCE_OF_TRUTH_MASTER.md` | top-level reference |
| `docs/`, `scripts/` | live docs/scripts |
| `node_modules/`, `.git/`, `.vscode/` | system |
| `FINAL_GTM_CLOSURE_2026-04-25/` | locked baseline evidence |
| `LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT_2026-04-25/` | locked baseline evidence |
| `MASTER_PRELOCK_OPERATIONS_IMPLEMENTATION_2026-04-25/` | locked baseline evidence |
| `FEED_LP_CONTROL_EXPANSION_2026-04-25/` | locked baseline evidence |
| `FINAL_ALL_PORTALS_RECHECK_2026-04-25/` | locked baseline evidence |
| `MASTER_MANAGEMENT_IMPLEMENTATION_AND_FLOW_REPORT_2026-04-25/` | management report pack |
| `FINAL_SYSTEM_REAL_USER_TEST_AND_CLEANUP_2026-04-25/` | this pack |
| `archive/` | retains moved artifacts (already created) |

## Application source — no deletions

`aeronex-infraos/src/lib/mock-data.ts` and `aeronex-broker-terminal/src/lib/mock-data.ts` are imported as `??` fallback by 15 + 9 pages respectively. **They are NOT safe to delete in this pass** — they would break those pages' static fallback. They are scheduled in [MODULE_PASS_FAIL_GAP_REPORT.md](MODULE_PASS_FAIL_GAP_REPORT.md) as a documented bug-fix-bucket sweep (remove `??` fallbacks first, then delete the file).
