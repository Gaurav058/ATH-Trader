# Redeploy Current State — All Four Portals (2026-05-19)

**Phase 2E:** DEFERRED. None of the 2E patches (X-ccy P&L, sandbox UI card, AI Console execute, approvals aggregator, mobile close-trade modal, Phase 2E schema migration) are applied in this deploy.

**This deploy ships:** the current working tree — Phase 2A → Phase 2D work that is on disk but not yet pushed to `origin/main`, plus all the previously merged commits since the last live cut.

**Repo:** `https://github.com/ATHbusiness/ATH_Trader.git`
**Branch:** `main`
**Last live commit on origin:** `151bd5a feat: auto-generate Broker ID + add Billing Cycle and Lifecycle to New Tenant form (Phase 6)`

---

## ⚠️ STOP — Read this before doing anything

`git diff --stat` shows **`aeronex-api/prisma/schema.prisma | 330 +++++++++++++++++-`**.

The most recent migration in `prisma/migrations/` is `20260519120000_g2_account_group_allowed_symbols`, which only adds one column. That means **~329 of those 330 schema lines have no matching SQL migration on disk.**

If you push the API code as-is and the prod DB has not had the corresponding migration applied, the new code will reference columns / tables / enums that do not exist in prod, and every request that hits the affected route will 500.

**Fix order (mandatory):**

1. Snapshot prod DB → keep a recoverable checkpoint.
2. Run `prisma migrate dev` locally against a **prod-shaped staging DB** to let Prisma auto-generate the missing migration.
3. **Review** the generated SQL line-by-line. Confirm: no `DROP COLUMN`, no `DROP TABLE`, no type-narrowing on populated columns, no `NOT NULL` adds without a `DEFAULT`. If you see any of those, **stop and ask**.
4. Apply the migration to staging, run smoke (§7), then apply to prod (§5).
5. Only then deploy the four Vercel apps.

If the generated migration looks risky and you'd rather hold back the schema changes, see §10 (option B — code-only deploy).

---

## 0. Inventory of what's about to ship

| Surface | State | What's in it |
|---|---|---|
| `aeronex-api` | 24 modified files + schema.prisma (330 lines) + seed.ts | Phase 2A–2D hardening, governance, money/withdrawals workflow, trades open/close gates, account-groups, AI anomalies, agreement, password-reset, rate-limit additions |
| `aeronex-broker-terminal` | 4 modified files | account-groups UI, ai-risk page, approval-queue, middleware |
| `aeronex-client-terminal` | 13 modified files | agreement page, funds/withdraw, history, layout/shell, globals.css, notifications, status-bar, trade-ticket, adapters, api-client, api-types, middleware |
| `aeronex-infraos` | 5 modified files | risk-engine, security/audit, security/ssl, tenants/[id], new-tenant-dialog, nav |
| Untracked | `REMEDIATION-PATCHES-2026-05-19/` + `DEPLOY-R1-R6.md` | Analysis docs only — **do NOT include in the deploy commit** |

The `REMEDIATION-PATCHES-2026-05-19/` folder contains the Phase 2D spec, the Phase 2E spec (deferred), the four-portal audit, and other analysis. None of it is product code. Keep it out of the prod commit.

---

## 1. Pre-flight (10 min)

All commands run from the repo root: `/path/to/ATH-Trader`.

```bash
# 1.1 Confirm you are on main and origin is correct
git status
git remote -v
# Expected: branch main, origin = https://github.com/ATHbusiness/ATH_Trader.git

# 1.2 Snapshot the production DB BEFORE anything else
#     Supabase: Dashboard → Database → Backups → "Create on-demand backup"
#     Save the backup ID into the change record:
#         PROD_DB_BACKUP_ID = ______________________

# 1.3 Verify toolchain
node -v   # expect v22.x
npm -v    # expect 10.x

# 1.4 Verify Vercel CLI (install if missing)
vercel --version || npm install -g vercel@latest
vercel whoami   # must show athbusinesslive@gmail.com (or the team that owns the four projects)

# 1.5 Confirm Vercel project links exist
#     Each app folder should already be `vercel link`-ed.
#     If aeronex-api/.vercel/project.json is missing, run inside that folder:
#         vercel link --yes --project aeronex-api
#     Repeat for aeronex-infraos, aeronex-broker, aeronex-client.
```

If any of 1.1–1.5 fails, stop and resolve before continuing.

---

## 2. Generate the missing Prisma migration (15 min) — CRITICAL

You must do this against a **clone / branch of the prod DB**, never against prod itself. Supabase makes this easy: Dashboard → Branches → "Create branch from production" → copy the branch `DATABASE_URL` and `DIRECT_URL`.

```bash
cd aeronex-api

# 2.1 Install
npm install

# 2.2 Point Prisma at the staging branch DB
export DATABASE_URL='postgresql://...staging-branch...'
export DIRECT_URL='postgresql://...staging-branch-direct...'

# 2.3 Confirm baseline is in sync with origin/main
git stash push -u -m 'pre-migrate-gen'
npm exec prisma migrate status
# Expected: "Database schema is up to date!"
git stash pop

# 2.4 Now let Prisma diff the modified schema and write the SQL.
#     CHOOSE THE NAME CAREFULLY — it will be on disk forever.
npm exec prisma migrate dev --name phase_2a_2d_consolidated
# Prisma will:
#   - read your modified schema.prisma
#   - generate prisma/migrations/<ts>_phase_2a_2d_consolidated/migration.sql
#   - apply it to the staging branch DB
#   - regenerate the typed client
```

### 2.5 Review gate — DO NOT SKIP

Open the generated `migration.sql` and read every statement.

| Statement | Action |
|---|---|
| `CREATE TABLE` | Safe. |
| `ALTER TABLE ... ADD COLUMN ... NULL` (or with `DEFAULT`) | Safe. |
| `CREATE TYPE` (enum) | Safe. |
| `CREATE INDEX` | Safe but watch table size — for large tables prefer `CREATE INDEX CONCURRENTLY` and split out by hand. |
| `ALTER TABLE ... ADD COLUMN ... NOT NULL` **without DEFAULT** | **STOP.** Will fail on populated tables. Add a default or backfill first. |
| `ALTER TABLE ... ALTER COLUMN ... TYPE` (narrowing) | **STOP.** Risk of data loss. Audit row-by-row before allowing. |
| `DROP COLUMN` | **STOP.** Confirm no application code reads it. |
| `DROP TABLE` | **STOP.** Confirm no application code reads it. |
| `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` | Acceptable but expensive on large tables; review. |

If any STOP-tier statement appears, paste the generated SQL into the change-record review channel and get AJ + FM sign-off before continuing.

### 2.6 Smoke test the staging DB

```bash
npm exec prisma db execute --stdin <<'SQL'
SELECT COUNT(*) AS users    FROM "User";
SELECT COUNT(*) AS tenants  FROM "Tenant";
SELECT COUNT(*) AS accounts FROM "Account";
SELECT COUNT(*) AS trades   FROM "Trade";
SELECT COUNT(*) AS audit    FROM "AuditEntry";
SQL
```

Compare the five counts against a fresh count from a read-only prod connection. They must be **identical** (the staging branch is a clone of prod taken in 1.2, so any drift means something is wrong).

---

## 3. Local build verification (10 min)

From the repo root, for each portal in order:

```bash
# 3.1 aeronex-api
cd aeronex-api
npm install
npm exec prisma generate
npx tsc --noEmit
npm run build
cd ..

# 3.2 aeronex-infraos
cd aeronex-infraos
npm install
npx tsc --noEmit
npm run build
cd ..

# 3.3 aeronex-broker-terminal
cd aeronex-broker-terminal
npm install
npx tsc --noEmit
npm run build
cd ..

# 3.4 aeronex-client-terminal
cd aeronex-client-terminal
npm install
npx tsc --noEmit
npm run build
cd ..
```

**Stop conditions:**

- Any `tsc --noEmit` error → fix before continuing. Do not deploy with type errors.
- Any `next build` error → fix before continuing.
- Any `Cannot find module` / Prisma model not found → §2 didn't apply cleanly; re-run.

---

## 4. Commit & push (5 min)

```bash
cd /path/to/ATH-Trader

# 4.1 Confirm REMEDIATION folder + temp files are gitignored or excluded
git status -s | grep -E '^\?\?' | head -20

# 4.2 Stage only the product code + the new migration.
#     Do NOT git add -A — that pulls in the analysis folder.
git add aeronex-api/prisma/schema.prisma
git add aeronex-api/prisma/seed.ts
git add aeronex-api/prisma/migrations/  # the new one from §2.4
git add aeronex-api/src/
git add aeronex-broker-terminal/src/
git add aeronex-client-terminal/src/
git add aeronex-infraos/src/
git add .gitignore

# 4.3 Confirm the diff that will land
git status
git diff --cached --stat

# 4.4 Commit
git commit -m "$(cat <<'EOF'
deploy: Phase 2A–2D consolidated release across all four portals

API:
- Trades open/close gates, account-groups allowedSymbols whitelist,
  rate-limit additions, money workflow tightening, agreement,
  password-reset, AI anomalies, audit refinements.

Broker Terminal:
- Account-groups UI, AI-risk page, approval-queue, middleware updates.

Client Terminal:
- Agreement page, withdraw flow, history, layout/shell polish,
  notifications, status-bar, trade-ticket, adapters, api-client.

InfraOS:
- Risk-engine, security audit + SSL pages, tenant detail,
  new-tenant-dialog, nav.

Schema: phase_2a_2d_consolidated migration (additive only — reviewed §2.5).

Phase 2E (X-ccy P&L, AI Console execute, sandbox UI, approvals
aggregator, mobile close modal) is deferred to a follow-up release.
EOF
)"

# 4.5 Push
git push origin main
```

---

## 5. Apply migration to production DB (5 min)

Run from `aeronex-api/`, with `DATABASE_URL` / `DIRECT_URL` pointing at **prod**, not staging.

```bash
cd aeronex-api

export DATABASE_URL='postgresql://...prod...'
export DIRECT_URL='postgresql://...prod-direct...'

# Confirm we're on the right DB
npm exec prisma migrate status
# Expected: shows the new migration as "Not yet applied"

# Apply
npm exec prisma migrate deploy

# Confirm
npm exec prisma migrate status
# Expected: "Database schema is up to date!"
```

If `migrate deploy` errors:

- **Stop the Vercel deploys (§6).** The API will not boot against the new code if the DB is in a half-applied state.
- Roll back the migration: see §9.

---

## 6. Deploy the four Vercel projects (15 min)

Vercel will auto-detect the push from §4.5 if each project is wired to `main`. To force the order and to capture deploy URLs for the change record, deploy from CLI in this order:

```bash
# 6.1 API FIRST (other portals depend on it)
cd aeronex-api
vercel --prod --confirm
# Save the deployment URL into the change record:
#     API_DEPLOY_URL = ____________________

# 6.2 InfraOS
cd ../aeronex-infraos
vercel --prod --confirm
#     INFRAOS_DEPLOY_URL = ____________________

# 6.3 Broker Terminal
cd ../aeronex-broker-terminal
vercel --prod --confirm
#     BROKER_DEPLOY_URL = ____________________

# 6.4 Client Terminal
cd ../aeronex-client-terminal
vercel --prod --confirm
#     CLIENT_DEPLOY_URL = ____________________
```

**Watch:** for each deploy, wait until status is **Ready**. If any build fails:

- Pull the build log: `vercel logs <deployment-url>`
- Fix locally, push, redeploy.
- Do **not** continue to the next portal until the failing one is green.

---

## 7. Production smoke tests (15 min)

Run these in order. Each must pass before the next.

### 7.1 API health

```bash
curl -sf https://api.aeronexsoftsolutions.com/api/health | jq .
# Expected: {"status":"ok", ...}

curl -sf https://api.aeronexsoftsolutions.com/api/health/db | jq .
# Expected: {"db":"ok", ...} — confirms Prisma can talk to the new schema
```

### 7.2 InfraOS

- Open `https://infraos.aeronexsoftsolutions.com`
- Log in with InfraOS admin
- **Security → Audit:** rows render, severity colours apply, no console errors.
- **Security → SSL:** calendar renders, no 500s.
- **Tenants → (any tenant) → Detail:** edit dialog opens, no console errors.
- **New Tenant dialog:** broker-id auto-generates, billing cycle dropdown works, lifecycle dropdown works.

### 7.3 Broker Terminal

- Open `https://broker.aeronexsoftsolutions.com`
- Log in with broker admin
- **Account groups:** list renders, "allowed symbols" column visible, can edit a group.
- **Risk → AI Risk:** page renders.
- **Money → Approvals queue:** loads pending withdrawals/deposits.

### 7.4 Client Terminal

- Open `https://app.aeronexsoftsolutions.com`
- Log in as a test client
- **Agreement:** page loads, accept/decline buttons work for unsigned users.
- **Funds → Withdraw:** new flow renders end-to-end.
- **History:** trade and money history both render.
- **Settings → Notifications:** preferences render.
- **Trade ticket:** open + close a 0.01-lot demo trade. Confirm P&L records correctly.

### 7.5 Error budget check

After 30 minutes of soak, check Sentry across all four projects:

- Expected baseline error rate per project: roughly equal to pre-deploy.
- **Acceptable delta:** ≤ 5 new errors / 5 min averaged.
- **Trigger rollback:** ≥ 20 new errors / 5 min, or any single critical-class error (auth bypass, DB connection failures, 500s on a hot path).

---

## 8. Persona sign-offs (required before broadcast)

| Persona | Owns | Pass criteria |
|---|---|---|
| **AJ (Tech)** | §3 build + §5 migration + §7.1 API smoke | tsc clean, build clean, migration shows "up to date", health endpoints 200 |
| **GS (UX)** | §7.2 + §7.3 + §7.4 portal smokes | every portal walked end-to-end, no console errors, no broken pages |
| **ZS (Security)** | Auth + 2FA + audit log integrity | login + 2FA path works on all three portals, audit page shows new rows for the smoke actions |
| **FM (Finance)** | Trade open/close P&L + money workflow | demo open + close shows correct P&L, withdrawal queue renders, balances reconcile |
| **Sara (Mobile/QA)** | Mobile breakpoints on broker + client | client portal on iOS Safari + Android Chrome — nav, trade ticket, history readable |

Block the broadcast until **all five** sign off.

---

## 9. Rollback playbook

### 9.1 If §5 migration fails mid-apply

```bash
# Restore the prod DB from the backup taken in §1.2
# Supabase: Dashboard → Database → Backups → restore PROD_DB_BACKUP_ID

# Verify
npm exec prisma migrate status
# Expected: shows last live migration as the head
```

### 9.2 If §6 Vercel deploy is bad (code rollback, DB stays new)

The four Vercel projects each retain the previous deployment. Roll back from the Vercel dashboard:

- Project → **Deployments** → click the **previous Ready** deployment → **Promote to Production**.
- Repeat for all four projects.

This is the fastest path. The DB will still have the new migration applied; that's safe because the new schema is purely additive (assuming §2.5 was honoured).

### 9.3 Full rollback (code + DB)

Only if §9.2 doesn't stabilise the system:

```bash
# Revert the commit on origin/main
git revert <commit-sha-from-§4.4>
git push origin main

# Restore the DB
# Supabase: Dashboard → Database → Backups → restore PROD_DB_BACKUP_ID

# Re-deploy each Vercel project to pull the reverted code
cd aeronex-api && vercel --prod --confirm
cd ../aeronex-infraos && vercel --prod --confirm
cd ../aeronex-broker-terminal && vercel --prod --confirm
cd ../aeronex-client-terminal && vercel --prod --confirm
```

Open an incident in §11 if you reach 9.3.

---

## 10. Alternative — code-only deploy (if §2.5 review fails)

If the Prisma-generated migration in §2.4 contains any STOP-tier statement and you don't want to negotiate that today, **abort the deploy** rather than ship half. Two reasons:

- The API code already on disk **references** the new schema. Shipping it without the migration causes runtime crashes.
- Shipping only the three terminal portals without the API is fine UI-wise but produces the same crashes the moment a user hits a backend route that needs the new fields.

A safe code-only deploy is only possible if you first **revert** the schema-related parts of the API code locally so that the code on `main` works against the old schema. That's a 30–60 min surgical job that I'd flag as scope creep on a "redeploy what's built" request. Decision is yours — flag it if you want me to scope the revert subset.

---

## 11. Incident contacts

```
Tech (AJ):       <fill in>
UX (GS):         <fill in>
Security (ZS):   <fill in>
Finance (FM):    <fill in>
Mobile (Sara):   <fill in>

On-call escalation: <fill in>
Status page:       <fill in>
Sentry org:        <fill in>
Vercel team:       <fill in>
Supabase org:      <fill in>
```

---

## 12. Change record (paste into your ticketing system)

```
Release tag:       2026-05-19-phase-2a-2d-consolidated
Branch shipped:    main
Commit shipped:    ____________________  (sha from §4.4)
Vercel deploys:
  - api:           ____________________
  - infraos:       ____________________
  - broker:        ____________________
  - client:        ____________________
Prisma migration:  phase_2a_2d_consolidated  (applied via §5)
Prod DB backup:    ____________________  (taken in §1.2)
Deferred to next release:  Phase 2E (X-ccy P&L, AI Console execute,
                           sandbox UI card, approvals aggregator,
                           mobile close-trade modal).
Start time:        ____________________
End time:          ____________________
Outcome:           [ ] Success   [ ] Rolled back   [ ] Partial — see notes
Sign-offs:         AJ ____  GS ____  ZS ____  FM ____  Sara ____
```

---

**End of runbook.**

This file is the single source of truth for the redeploy. Phase 2E deliverables remain on disk in `REMEDIATION-PATCHES-2026-05-19/` and are excluded from this release.
