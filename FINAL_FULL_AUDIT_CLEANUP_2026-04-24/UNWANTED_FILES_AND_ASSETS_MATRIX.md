# UNWANTED FILES AND ASSETS MATRIX
Series: FINAL_FULL_AUDIT_CLEANUP_2026-04-24

Legend: 🟢 SAFE DELETE · 🟡 CONDITIONAL DELETE · 🔒 PRESERVE

## Evidence matrix

| # | Path | Type | Reason | Reference evidence | Class |
|---|---|---|---|---|---|
| 1 | `aeronex-api/tsconfig.tsbuildinfo` | TypeScript incremental cache | Regenerable, runtime not dependent | Written by `tsc --build`; not referenced by runtime | 🟢 |
| 2 | `aeronex-client-terminal/tsconfig.tsbuildinfo` | Same | Same | Same | 🟢 |
| 3 | `aeronex-client-terminal/tsconfig.tmp.tsbuildinfo` | Temp file | `.tmp.` prefix indicates leftover | Not referenced anywhere | 🟢 |
| 4 | `aeronex-broker-terminal/tsconfig.tsbuildinfo` | TypeScript incremental cache | Same | Same | 🟢 |
| 5 | `aeronex-infraos/tsconfig.tsbuildinfo` | TypeScript incremental cache | Same | Same | 🟢 |
| 6 | `aeronex-api/scripts/remove-legacy-prod-bindings.ts` | One-shot cleanup script | Executed in prior pass | See [FINAL_GO_LIVE_LOCK_2026-04-24/LEGACY_BINDING_REMOVAL_REPORT.md](../FINAL_GO_LIVE_LOCK_2026-04-24/LEGACY_BINDING_REMOVAL_REPORT.md) | 🟡 (kept as auditable evidence; safe to remove on operator sign-off) |
| 7 | `aeronex-api/scripts/seeded-user-cleanup.ts` | One-shot cleanup script | Executed in prior pass | See [FINAL_GO_LIVE_LOCK_2026-04-24/SEEDED_USER_ROTATION_AND_DELETION_REPORT.md](../FINAL_GO_LIVE_LOCK_2026-04-24/SEEDED_USER_ROTATION_AND_DELETION_REPORT.md) | 🟡 |
| 8 | `aeronex-api/scripts/prod-provider-normalise.ts` | One-shot normaliser | Executed in an earlier pass | Git history | 🟡 |
| 9 | `aeronex-api/ath_check.sql` | Ad-hoc SQL check | Re-runnable but standalone; operator may want kept | Not auto-run | 🟡 |
| 10 | `docs/reports/AeroNex-Client-Deployment-GoLive-Verdict-v9.docx` | Historic verdict (docx binary) | Superseded by current FINAL_* series | Release record | 🟡 (kept as release archive) |
| 11 | `docs/reports/AeroNex-Final-GoLive-Verdict-v7.docx` | Same | Same | Same | 🟡 |
| 12 | `docs/reports/AeroNex-Localhost-Testing-Prompt-v10.docx` | Historic testing prompt | Superseded | Same | 🟡 |
| 13 | `docs/reports/AeroNex-Mutation-API-Hardening-Verdict-v8.docx` | Historic verdict | Superseded | Same | 🟡 |
| 14 | `docs/reports/AeroNex-Architecture-Flowchart.html` | Historic flowchart | Superseded by [docs/ECOSYSTEM_ARCHITECTURE.md](../docs/ECOSYSTEM_ARCHITECTURE.md) | Same | 🟡 |
| 15 | `docs/reports/AeroNex-Route-Pipeline-Architecture.pdf` | Historic PDF | Superseded | Same | 🟡 |

## PRESERVE list (sampled; full list in [PRESERVED_CRITICAL_FILES_LIST.md](PRESERVED_CRITICAL_FILES_LIST.md))

All of the following are load-bearing or deliberately retained:

- **Runtime**: `aeronex-api/src/**`, each terminal's `src/**`
- **Canonical locks**: `aeronex-api/src/lib/env-guard.ts`, `market-data/runtime.ts`, `market-data/service.ts`, `rbac.ts`, `totp.ts`, `audit.ts`
- **Mock-data modules** (guarded): `aeronex-infraos/src/lib/mock-data.ts`, `aeronex-broker-terminal/src/lib/mock-data.ts`
- **Prisma**: `aeronex-api/prisma/schema.prisma`, `seed.ts` (protected), `migrations/`
- **Release records**: `FINAL_GO_LIVE_LOCK_2026-04-24/`, `FINAL_INTEGRATION_FIX_2026-04-24/`, `FINAL_OPERATIONS_READINESS_2026-04-24/`, `AUDIT_REPORTS_2026-04-23/`, top-level historical `.md`
- **Diagnostic scripts**: `scripts/audit-auth-probe.mjs`, `full-audit.mjs`, `fresh-runtime-pass.mjs`, `client-terminal-final-validate.mjs`, `prod-test.ps1`, `uat-api-tests.sh`
- **Tenant data**: `aeronex-api/uploads/BRK-1001/*.png`
- **Infra**: `Caddyfile`, `ecosystem.config.js`, `package.json`, `.env.example`

## Deletion execution plan (this pass)

Only 🟢 SAFE DELETE items (5 tsbuildinfo files) will be executed in this pass. All 🟡 CONDITIONAL items are flagged for operator review in [CONDITIONAL_DELETE_REVIEW_LIST.md](CONDITIONAL_DELETE_REVIEW_LIST.md).

## Rationale for conservative posture

The prior Final-Go-Live-Lock pass already performed the large destructive cleanup (legacy PROD bindings + historic seeded user accounts). What remains on disk is either:

- Load-bearing code / data / configuration,
- Release records that must be retained by policy,
- Regenerable caches (the only category safe to delete in this pass).

A forensic second-pass destructive sweep would necessarily be aggressive against operator-tooling scripts and historical release documents — that requires explicit operator authorisation, documented in the CONDITIONAL list.
