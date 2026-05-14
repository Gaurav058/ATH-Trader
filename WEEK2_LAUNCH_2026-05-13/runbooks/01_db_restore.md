# Runbook 01 — Neon Postgres restore

**Severity:** SEV1 (data loss / corruption / accidental DROP).
**Owner:** Founder + on-call infra.

## Symptom
- `prisma` migrations report missing tables / columns.
- Application 500s with `relation "X" does not exist` / `column "X" does not exist`.
- Production data appears reverted to an earlier state.
- Neon branch shows unexpected schema diff vs. `aeronex-api/prisma/schema.prisma`.

## Detect

1. **Confirm scope** — is it a single tenant, a single table, or the whole DB?
   ```bash
   DATABASE_URL=$READ_ONLY_DB_URL psql -c "SELECT id, name, lifecycle FROM \"Tenant\" ORDER BY id;"
   ```
2. **Confirm no recent migration mid-flight** — check Railway deploy log
   for `prisma migrate deploy` outcome.
3. **Capture** — before doing anything destructive, snapshot current state
   via Neon → Branches → Create branch (`incident-$(date +%Y%m%d-%H%M)`).
   This freezes the corrupt state for forensic review.

## Mitigate

### Path A — point-in-time restore (Neon PITR)

Use this when corruption is recent (< 7 days back) and you know the timestamp.

1. Open Neon console → project `aeronex-prod` → Branches.
2. Create a new branch from a timestamp BEFORE the corruption.
   - Name it `restore-$(date +%Y%m%d-%H%M)`.
   - This branch gets its own connection string; copy it.
3. Validate by connecting in psql and running a known-good query:
   ```bash
   psql "$RESTORE_DB_URL" -c "SELECT COUNT(*) FROM \"Tenant\";"
   psql "$RESTORE_DB_URL" -c "SELECT MAX(\"createdAt\") FROM \"AuditEntry\";"
   ```
4. If clean, **promote** the restore branch to primary:
   - Set new branch as default in Neon.
   - Update Railway `DATABASE_URL` and `DIRECT_URL` env vars to the new
     connection string.
   - Redeploy `aeronex-api` (Railway → service → Deploy).
5. Verify health:
   ```bash
   curl -s https://api.aeronex.com/api/health | jq
   ```

### Path B — logical restore from `scripts/db-backup.ts`

Use this if PITR is unavailable or the issue is older than retention.

1. List backups:
   ```bash
   ls -lh ~/aeronex-backups/*.dump | tail -20
   ```
2. On a fresh Neon branch:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl \
     -d "$NEW_BRANCH_DB_URL" \
     ~/aeronex-backups/aeronex-prod-YYYY-MM-DD.dump
   ```
3. Run schema sync to be sure the migrations match:
   ```bash
   cd aeronex-api && DATABASE_URL="$NEW_BRANCH_DB_URL" npx prisma migrate deploy
   ```
4. Promote branch as above.

## Rollback

- If the restore branch behaves WORSE than the incident state, you can
  swap `DATABASE_URL` back to the original (corrupt) branch — nothing
  in Path A modifies the original branch, it remains read-accessible.
- If you used Path B and overwrote the original, the incident-snapshot
  branch captured in **Detect** step 3 is your safety net.

## Postmortem

- Capture timeline: `incident_started_at`, `detected_at`, `mitigated_at`,
  `resolved_at`.
- Root cause categories — accidental destructive query, migration bug,
  Neon platform incident, application-level bad write.
- Action items must include: (1) a query-firewall rule if it was a
  human destructive query; (2) a `prisma migrate diff` CI gate if it
  was a bad migration.
