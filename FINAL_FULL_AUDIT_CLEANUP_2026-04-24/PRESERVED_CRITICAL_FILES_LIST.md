# PRESERVED CRITICAL FILES LIST
Series: FINAL_FULL_AUDIT_CLEANUP_2026-04-24

Files and directories in this list were **not** deleted and **must not** be deleted without operator authorisation + full regression re-run.

## 1. Canonical runtime locks
- `aeronex-api/src/lib/env-guard.ts`
- `aeronex-api/src/lib/runtime-mode.ts`
- `aeronex-api/src/lib/market-data/runtime.ts`
- `aeronex-api/src/lib/market-data/service.ts`
- `aeronex-api/src/lib/market-data/` (entire adapter tree)
- `aeronex-api/src/lib/rbac.ts`
- `aeronex-api/src/lib/audit.ts`
- `aeronex-api/src/lib/totp.ts`
- `aeronex-api/src/lib/auth.ts`
- `aeronex-api/src/lib/auth-handlers.ts`
- `aeronex-api/src/lib/csrf.ts`
- `aeronex-api/src/lib/rate-limit.ts`
- `aeronex-api/src/lib/step-up.ts`
- `aeronex-api/src/lib/pricing.ts`
- `aeronex-api/src/lib/margin.ts`
- `aeronex-api/src/lib/money.ts`
- `aeronex-api/src/lib/login-audit.ts`
- `aeronex-api/src/lib/retention-policy.ts`
- `aeronex-api/src/lib/kyc-provider.ts`
- `aeronex-api/src/lib/aml-monitor.ts`
- `aeronex-api/src/lib/features.ts`
- `aeronex-api/src/lib/error-reporting.ts`

## 2. API surface
All routes under `aeronex-api/src/app/api/**`.

## 3. Terminal source trees
- `aeronex-client-terminal/src/**`
- `aeronex-broker-terminal/src/**`
- `aeronex-infraos/src/**`

Including the guarded mock-data modules:
- `aeronex-infraos/src/lib/mock-data.ts`
- `aeronex-broker-terminal/src/lib/mock-data.ts`

## 4. Prisma
- `aeronex-api/prisma/schema.prisma`
- `aeronex-api/prisma/seed.ts` (prod-refusing)
- `aeronex-api/prisma/migrations/**`

## 5. Public prod feature flags module
- `aeronex-infraos/src/lib/public-prod.ts` (`SYNTHETIC_PANELS_HIDDEN`)

## 6. Tenant uploads
- `aeronex-api/uploads/**` (tenant-owned data)

## 7. Live build artefacts
- `aeronex-api/.next/`
- `aeronex-client-terminal/.next/`
- `aeronex-broker-terminal/.next/`
- `aeronex-infraos/.next/`
- Each app's `logs/`

## 8. Infrastructure
- `ecosystem.config.js` (PM2)
- `Caddyfile` (reverse proxy)
- `package.json` (root + per-app)
- `.env.example` files
- `.gitignore` files
- `.vscode/` (IDE config)
- `.editorconfig`
- `.eslintrc.json` (per app)
- `tsconfig.json` (per app)
- `tailwind.config.ts` (per app)
- `postcss.config.mjs` (per app)
- `next.config.ts` (per app)

## 9. Operator diagnostic / validation scripts
Workspace `scripts/`:
- `audit-all-routes.ps1`
- `audit-auth-probe.mjs`
- `bootstrap.mjs`
- `client-terminal-final-validate.mjs`
- `client-terminal-qa-test.ps1`
- `fresh-runtime-pass.mjs`
- `full-audit.mjs`
- `prod-test.ps1`
- `uat-api-tests.sh`
- `loadtest/`

API `aeronex-api/scripts/`:
- `clean-host-staging-probe.ts`
- `twelve-only-negative-test.ts`
- `list-prod-bindings.ts`
- `list-users.ts`
- `show-fp-td1.ts`
- `db-backup.ts`
- `db-restore.ts`
- `sentry-setup.sh`

## 10. Release records (immutable archives)
- `AUDIT_REPORTS_2026-04-23/` — 10 files
- `FINAL_INTEGRATION_FIX_2026-04-24/` — 12 files
- `FINAL_GO_LIVE_LOCK_2026-04-24/` — 16 files
- `FINAL_OPERATIONS_READINESS_2026-04-24/` — 10 files
- `FINAL_FULL_AUDIT_CLEANUP_2026-04-24/` — 10 files (this series)
- `docs/ECOSYSTEM_ARCHITECTURE.md`
- `README.md`

## 11. Documentation retained without deletion this pass
Top-level markdown release records (flagged CONDITIONAL for later operator decision; see [CONDITIONAL_DELETE_REVIEW_LIST.md](CONDITIONAL_DELETE_REVIEW_LIST.md)).

## 12. Dependency graphs
- All `node_modules/` — retained (standard practice: do not delete from a running system).
- All `package-lock.json` — retained (deterministic dependency resolution).

---

**Policy:** any deletion of an item in this list invalidates the current release evidence and requires a full re-validation pass (build + probe + negative tests + pen-test) before re-certifying.
