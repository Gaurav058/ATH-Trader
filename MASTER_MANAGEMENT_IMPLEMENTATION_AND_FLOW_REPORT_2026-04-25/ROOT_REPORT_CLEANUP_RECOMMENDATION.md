# Root Report Cleanup Recommendation (Optional, Non-Destructive)

**Date:** 2026-04-25
**Posture:** Recommendation only. Nothing is moved or deleted by this report. Operator decides during deployment / documentation passes.

## Goal
Tidy the workspace root without losing any release or audit evidence.

## Proposed structure (apply only when authorised)

```
ATH-Trader/
├── (apps unchanged: aeronex-api, aeronex-infraos, aeronex-broker-terminal, aeronex-client-terminal)
├── docs/                     (unchanged)
├── scripts/                  (unchanged)
├── reports/
│   ├── current/              (the locked baseline + the master pack)
│   │   ├── FINAL_GTM_CLOSURE_2026-04-25/
│   │   ├── FINAL_ALL_PORTALS_RECHECK_2026-04-25/
│   │   ├── LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT_2026-04-25/
│   │   ├── MASTER_PRELOCK_OPERATIONS_IMPLEMENTATION_2026-04-25/
│   │   ├── FEED_LP_CONTROL_EXPANSION_2026-04-25/
│   │   └── MASTER_MANAGEMENT_IMPLEMENTATION_AND_FLOW_REPORT_2026-04-25/
│   ├── chain/                (recent precursors retained)
│   │   ├── ALL_PORTALS_LOCALHOST_RETEST_2026-04-25/
│   │   ├── FINAL_OPERATIONS_READINESS_2026-04-24/
│   │   ├── FINAL_GO_LIVE_LOCK_2026-04-24/
│   │   ├── FINAL_ZERO_ERROR_VALIDATION_2026-04-24/
│   │   ├── FINAL_FULL_AUDIT_CLEANUP_2026-04-24/
│   │   ├── FINAL_INTEGRATION_FIX_2026-04-24/
│   │   ├── BROKER_INFRA_LOGIN_DIAGNOSIS_2026-04-24/
│   │   └── LOCAL_AUTH_RESET_2026-04-24/
│   └── archive/              (early discovery)
│       └── AUDIT_REPORTS_2026-04-23/
└── (top-level files unchanged: README.md, ATH_PROJECT_SOURCE_OF_TRUTH_MASTER.md, etc.)
```

## Steps (only when authorised)
1. Create `reports/current`, `reports/chain`, `reports/archive`.
2. Move folders into the matching tier per the layout above (use `git mv` to preserve history).
3. Update any cross-links in `MASTER_INDEX.md` and the moved reports' relative paths.
4. Run a build of all 4 apps to confirm nothing referenced these folders by path (none expected — they are documentation).
5. Commit as a single PR titled `docs: consolidate report folders into reports/{current,chain,archive}` with full diff for governance review.

## Hard constraints
- No deletions. Every file currently in the workspace must end up in the new location.
- No edits to release evidence content. Only path moves.
- The four apps and `docs/`, `scripts/`, root config files (`Caddyfile`, `ecosystem.config.js`, `package.json`) are NOT touched.

## When NOT to run this
- During an active deployment cycle.
- Mid-incident.
- Without an explicit "documentation cleanup" approval recorded in release governance.

## Status
Recommendation only. **No cleanup is performed by this report**.
