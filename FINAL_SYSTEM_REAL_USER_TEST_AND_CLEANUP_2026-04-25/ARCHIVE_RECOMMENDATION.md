# Archive Recommendation (Optional, Non-Destructive)

**Date:** 2026-04-25
**Posture:** Recommendation only. Nothing executed by this report.

## Recommended target structure

```
ATH-Trader/
├── (apps unchanged)
├── archive/
│   └── transient-logs-2026-04-25/   ← already created this pass
├── reports/
│   ├── current/
│   │   ├── FINAL_GTM_CLOSURE_2026-04-25/
│   │   ├── FINAL_ALL_PORTALS_RECHECK_2026-04-25/
│   │   ├── LAUNCH_GRADE_RESET_AND_TRUTH_AUDIT_2026-04-25/
│   │   ├── MASTER_PRELOCK_OPERATIONS_IMPLEMENTATION_2026-04-25/
│   │   ├── FEED_LP_CONTROL_EXPANSION_2026-04-25/
│   │   ├── MASTER_MANAGEMENT_IMPLEMENTATION_AND_FLOW_REPORT_2026-04-25/
│   │   └── FINAL_SYSTEM_REAL_USER_TEST_AND_CLEANUP_2026-04-25/   ← this pack
│   ├── chain/
│   │   ├── ALL_PORTALS_LOCALHOST_RETEST_2026-04-25/
│   │   ├── BROKER_INFRA_LOGIN_DIAGNOSIS_2026-04-24/
│   │   ├── LOCAL_AUTH_RESET_2026-04-24/
│   │   ├── FINAL_GO_LIVE_LOCK_2026-04-24/
│   │   ├── FINAL_INTEGRATION_FIX_2026-04-24/
│   │   ├── FINAL_FULL_AUDIT_CLEANUP_2026-04-24/
│   │   ├── FINAL_OPERATIONS_READINESS_2026-04-24/
│   │   └── FINAL_ZERO_ERROR_VALIDATION_2026-04-24/
│   └── archive/
│       ├── AUDIT_REPORTS_2026-04-23/
│       ├── AERONEX-AUDIT-REPORT.md
│       ├── AERONEX-LIVE-INTEGRATION-GUIDE.md
│       ├── ATH-CLIENT-TERMINAL-STAGE-FREEZE.md
│       ├── FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md
│       ├── FRONTEND-ARCHITECTURE-REPORT.md
│       ├── OVERLAPPING-FIXES-APPLIED.md
│       ├── LOCAL_2FA_BYPASS_VALIDATION_2026-04-24.md
│       └── API_INVENTORY.csv
└── (top-level config unchanged)
```

## Steps when authorised
1. Create `reports/current`, `reports/chain`, `reports/archive`.
2. `git mv` each folder/file into the matching tier.
3. Update cross-links in any report that references a moved sibling.
4. Build the four apps to confirm no path was code-referenced.
5. Single PR titled `docs: consolidate report folders into reports/{current,chain,archive}`.

## Hard constraints
- No deletions. Only moves.
- App folders, `Caddyfile`, `ecosystem.config.js`, `package.json`, `package-lock.json`, `.gitignore`, `.editorconfig`, `README.md`, `ATH_PROJECT_SOURCE_OF_TRUTH_MASTER.md`, `docs/`, `scripts/` are **not** touched.

## When NOT to run
- Mid-deployment.
- Mid-incident.
- Without explicit "documentation cleanup" approval recorded in release governance.

**Status:** recommendation only.
