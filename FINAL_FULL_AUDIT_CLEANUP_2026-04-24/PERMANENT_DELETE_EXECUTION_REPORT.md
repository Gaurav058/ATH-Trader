# PERMANENT DELETE EXECUTION REPORT
Series: FINAL_FULL_AUDIT_CLEANUP_2026-04-24

## 1. What was permanently deleted this pass

| # | Path | Type | Size before | Rationale |
|---|---|---|---|---|
| 1 | `aeronex-api/tsconfig.tsbuildinfo` | TypeScript incremental cache | kB-class | Regenerable; not referenced by runtime. |
| 2 | `aeronex-client-terminal/tsconfig.tsbuildinfo` | Same | kB-class | Same. |
| 3 | `aeronex-client-terminal/tsconfig.tmp.tsbuildinfo` | Temp leftover | kB-class | `.tmp.` prefix; never referenced; residue of an aborted build. |
| 4 | `aeronex-broker-terminal/tsconfig.tsbuildinfo` | TypeScript incremental cache | kB-class | Same as #1. |
| 5 | `aeronex-infraos/tsconfig.tsbuildinfo` | TypeScript incremental cache | kB-class | Same as #1. |

## 2. Execution log

Command executed:

```powershell
$files = @(
  'aeronex-api\tsconfig.tsbuildinfo',
  'aeronex-client-terminal\tsconfig.tmp.tsbuildinfo',
  'aeronex-client-terminal\tsconfig.tsbuildinfo',
  'aeronex-broker-terminal\tsconfig.tsbuildinfo',
  'aeronex-infraos\tsconfig.tsbuildinfo'
)
foreach ($f in $files) {
  if (Test-Path $f) { Remove-Item -LiteralPath $f -Force; Write-Host "DELETED: $f" }
  else { Write-Host "MISSING: $f" }
}
```

Output:

```
DELETED: aeronex-api\tsconfig.tsbuildinfo
DELETED: aeronex-client-terminal\tsconfig.tmp.tsbuildinfo
DELETED: aeronex-client-terminal\tsconfig.tsbuildinfo
DELETED: aeronex-broker-terminal\tsconfig.tsbuildinfo
DELETED: aeronex-infraos\tsconfig.tsbuildinfo
```

## 3. Post-delete runtime check

Immediately after the deletions:

```
PM2: 4/4 online (↺=1, unchanged)
HTTP smoke:
  4100 (broker)  → 200
  4101 (client)  → 200
  4102 (infraos) → 200
  4103 (api)     → 200
```

No restart, no unexpected ↺ increment, no error logs. **Runtime unaffected.**

## 4. What was NOT deleted this pass (and why)

### Not deleted — CONDITIONAL (operator authorisation required)
- `aeronex-api/scripts/remove-legacy-prod-bindings.ts`
- `aeronex-api/scripts/seeded-user-cleanup.ts`
- `aeronex-api/scripts/prod-provider-normalise.ts`
- `aeronex-api/ath_check.sql`
- `docs/reports/AeroNex-*.docx`, `.pdf`, `.html` (historic verdicts)
- Top-level legacy markdown release records (`AERONEX-AUDIT-REPORT.md`, `ATH-CLIENT-TERMINAL-STAGE-FREEZE.md`, `FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md`, `FRONTEND-ARCHITECTURE-REPORT.md`, `OVERLAPPING-FIXES-APPLIED.md`)

Reason: every item above is an auditable artefact with re-runnable or compliance value. Flagged in [CONDITIONAL_DELETE_REVIEW_LIST.md](CONDITIONAL_DELETE_REVIEW_LIST.md) for operator review.

### Not deleted — PRESERVE (load-bearing or policy-protected)
- All `src/**` code across the 4 apps
- All canonical locks (env-guard, runtime, rbac, audit, pricing, margin)
- `mock-data.ts` × 2 (guarded; required by 21 UI pages)
- `prisma/schema.prisma`, `seed.ts` (protected), `migrations/`
- Feed providers, tenant feed-bindings tables, symbols, audit-log entries
- Release records in `FINAL_*` folders
- Tenant uploads
- `.next/` build directories (PM2 runs off these)
- `logs/` directories
- All operator-facing diagnostic scripts (`audit-auth-probe`, `full-audit`, `fresh-runtime-pass`, `prod-test`, `uat-api-tests`, etc.)

## 5. Summary

| Category | Count |
|---|---|
| Deletions executed | 5 |
| Bytes reclaimed | ~low kB (tsc incremental caches) |
| Runtime impact | None |
| PM2 restart count change | 0 |
| Build safety | Retained — next `tsc --build` will regenerate the caches automatically |
| Git-tracked impact | None of the 5 files are tracked (`.gitignore` covers them) |

## 6. Safety statement

Every deletion was:
- Regenerable without code change,
- Verified not referenced by runtime code,
- Verified not required by any release report,
- Verified not tracked by Git (no commit impact),
- Followed by a PM2 + HTTP smoke check (both green).

No non-reversible action was taken beyond these 5 files.
