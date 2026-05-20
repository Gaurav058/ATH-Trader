# RUNBOOK — Backup & Restore Drill (M13)

**Patch 22 · Phase 2C · 2026-05-19**

Owner: Platform / SRE
Pager: `aeronex-oncall`
Severity contract: any unrecoverable data loss is automatically SEV1.

This runbook is the canonical procedure for (a) the *monthly* backup-restore
drill that proves our RPO/RTO targets, and (b) the *break-glass* full restore
that we hope we never have to run.

It is intentionally explicit. Every step is a single command. Do not
improvise — log every command and its output to `#aeronex-incident` while
the drill is running.

---

## SLOs we are proving

| Metric | Target | Source of truth |
|---|---|---|
| RPO (max data loss) | 5 minutes | Postgres WAL archive lag |
| RTO (full restore) | 60 minutes | Drill end-to-end timer |
| Backup retention (full) | 30 days hot, 365 days cold | S3 lifecycle policy `aeronex-backups` |
| Backup retention (WAL) | 7 days hot | S3 lifecycle policy `aeronex-wal` |
| Drill cadence | Monthly, last Tuesday | This runbook |
| Last successful drill | Recorded in InfraOS → Operations → SLA tile "Last DR drill" |

A drill that exceeds the RTO target by more than 50% (i.e. > 90 minutes) is
filed as a SEV2 incident and prompts a follow-up review.

---

## Trigger conditions

Run this runbook when **any** of the following is true:

1. **Scheduled drill** — last Tuesday of the month, 14:00 UTC, against the
   `aeronex-dr` staging cluster.
2. **Real incident** — production primary is unrecoverable AND replica
   promotion has failed or is unsafe (e.g. corruption observed on both
   nodes).
3. **Quarterly audit** — auditor requests evidence of a successful restore
   within the past 90 days.
4. **Post-migration** — within 24h of any non-additive schema migration
   (e.g. a column drop), as a confidence check.

If you are unsure whether to invoke: invoke. A drill that finds nothing is
the cheapest possible outcome.

---

## Prerequisites

Before you start, verify:

- [ ] You are listed in the `oncall-platform` PagerDuty schedule, or are
      under direct supervision of someone who is.
- [ ] You have a `psql` client ≥ 16, `pg_dump`/`pg_restore` ≥ 16, and
      `aws` CLI v2 configured for the `aeronex-prod` and `aeronex-dr`
      accounts.
- [ ] You have `INFRAOS_ADMIN` access to the running platform (for the
      audit-trail records that bracket the drill).
- [ ] The `aeronex-dr` cluster exists and is in `READY` state. If not, this
      runbook cannot proceed — escalate to Platform lead.
- [ ] You have read the *previous* drill's log entry. If a known issue was
      filed and is still open, address it before starting.
- [ ] Slack `#aeronex-incident` is open. Post: *"Starting M13 DR drill,
      no production impact expected, ETA 60 min."*
- [ ] Page the secondary on-call so two pairs of eyes are on the channel.

If any prerequisite fails, **stop**. Do not proceed.

---

## Step 1 — Announce and lock the source

Drill mode (no production impact):

```bash
# Tag the drill window so the audit trail is unambiguous.
curl -fsS -X POST "$AERONEX_API/api/audit/manual-entry" \
  -H "Authorization: Bearer $INFRAOS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"DR_DRILL_START","severity":"WARN","targetType":"PLATFORM","targetId":"aeronex-prod"}'
```

Real-incident mode:

```bash
# Quiesce all writes to the wounded primary. Refuse new sessions.
psql "$PROD_DB_URL" -c "ALTER SYSTEM SET default_transaction_read_only = on; SELECT pg_reload_conf();"
# Cordon the API so user writes return 503 instead of timing out at the DB layer.
kubectl -n aeronex set env deploy/aeronex-api MAINTENANCE_MODE=true
```

In either mode, post the start timestamp in `#aeronex-incident` —
this is your RTO clock.

---

## Step 2 — Identify the recovery target

Decide *what* you are restoring **before** you fetch anything:

| Target type | When | What you need |
|---|---|---|
| Latest full + WAL replay to NOW | Real incident | Full + every WAL segment since |
| Latest full + WAL replay to T | Logical corruption discovered at T | Full + WAL up to T-1m |
| Specific full (drill) | Monthly drill | The most recent full backup |

Find the candidate full backup:

```bash
aws s3 ls "s3://aeronex-backups/full/" --recursive \
  | sort -k1,2 \
  | tail -n 10
```

Pick a row newer than the corruption window. **Write the exact key down**
in the incident channel — every later step references it.

```bash
BACKUP_KEY="full/2026-05-18T02-00-00Z/aeronex-prod.dump"
```

---

## Step 3 — Fetch and verify the backup

Download:

```bash
mkdir -p /var/dr/$(date -u +%Y%m%dT%H%M%SZ) && cd "$_"
aws s3 cp "s3://aeronex-backups/$BACKUP_KEY" ./backup.dump
aws s3 cp "s3://aeronex-backups/${BACKUP_KEY}.sha256" ./backup.dump.sha256
```

Verify integrity (this MUST pass — a corrupted backup is a SEV1 in its
own right):

```bash
sha256sum -c backup.dump.sha256
# Expected: backup.dump: OK
```

Inspect the dump header. Confirm Postgres version compatibility (the
restore target must be ≥ the dump version, ideally the same major):

```bash
pg_restore --list ./backup.dump | head -n 20
```

If the SHA fails or the version is older than the target cluster, **stop**
— use the previous-day's backup and file a SEV2 for the bad artifact.

---

## Step 4 — Prepare the restore target

Drill mode — `aeronex-dr` staging:

```bash
# Drop and recreate the target DB so we are not restoring on top of stale rows.
psql "$DR_ADMIN_URL" <<'SQL'
REVOKE CONNECT ON DATABASE aeronex FROM PUBLIC;
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
  WHERE datname='aeronex' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS aeronex;
CREATE DATABASE aeronex OWNER aeronex_app;
SQL
```

Real-incident mode — provision a fresh node:

```bash
# Spin a new managed Postgres instance from infra-as-code.
terraform -chdir=infra/aeronex-prod apply \
  -target=module.postgres_recovery \
  -var "recovery_label=dr-$(date -u +%Y%m%dT%H%M%SZ)"
# Wait until the new endpoint reports state=available.
```

Record the *target* connection string. Every command from here on writes
to the target, not prod:

```bash
TARGET_DB_URL="postgres://aeronex_app:***@aeronex-dr.internal:5432/aeronex"
```

---

## Step 5 — Restore the full backup

```bash
time pg_restore \
  --dbname="$TARGET_DB_URL" \
  --jobs=8 \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --verbose \
  ./backup.dump 2>&1 | tee restore.log
```

Notes:
- `--jobs=8` parallelises table restore. Tune for the target machine.
- `--exit-on-error` is non-negotiable. A silent partial restore is worse
  than no restore.
- `--no-owner` / `--no-privileges` lets us reattach grants in Step 7.
- The wall-clock time from this command IS the body of the RTO measurement.

If `pg_restore` exits non-zero, copy `restore.log` to
`s3://aeronex-incidents/$(date -u +%FT%TZ)/` immediately and escalate.

---

## Step 6 — Replay WAL (real-incident mode only)

Skip this section for drills — drills restore to the backup boundary.

```bash
# Stage the WAL segments produced after the full backup's LSN.
BACKUP_LSN=$(pg_controldata $TARGET_PGDATA | awk -F': *' '/Latest checkpoint location/ {print $2}')

aws s3 sync "s3://aeronex-wal/" "$TARGET_PGDATA/pg_wal_restore/" \
  --exclude '*' --include "*.partial" --include "0000000*"

# Drop a recovery.signal and let Postgres pull WAL until target time.
cat > "$TARGET_PGDATA/recovery.signal" <<EOF
restore_command = 'cp $TARGET_PGDATA/pg_wal_restore/%f %p'
recovery_target_time = '$RECOVERY_TARGET_UTC'
recovery_target_action = 'promote'
EOF

pg_ctl -D "$TARGET_PGDATA" start
# Tail logs until you see "consistent recovery state reached".
```

---

## Step 7 — Reattach application roles and grants

The backup excludes role-level grants. Re-run the canonical roles SQL:

```bash
psql "$TARGET_DB_URL" -f infra/postgres/roles.sql
psql "$TARGET_DB_URL" -f infra/postgres/grants.sql
```

Verify the app role can read every table that matters:

```bash
psql "$TARGET_DB_URL" -U aeronex_app -c "SELECT count(*) FROM \"Tenant\";"
psql "$TARGET_DB_URL" -U aeronex_app -c "SELECT count(*) FROM \"Trade\";"
psql "$TARGET_DB_URL" -U aeronex_app -c "SELECT count(*) FROM \"AuditEntry\" WHERE \"purgedAt\" IS NULL;"
```

A `permission denied` here means Step 7 has failed — fix before moving on.

---

## Step 8 — Verification queries (data-correctness gate)

Run **all** of the following against the restored database. Each must
match a known-good shape, not just "not throw":

```bash
# (a) Row-count anchors — compare against the pre-drill snapshot taken
#     from the production replica.
psql "$TARGET_DB_URL" -tAc "
  SELECT
    (SELECT count(*) FROM \"Tenant\")             AS tenants,
    (SELECT count(*) FROM \"User\")               AS users,
    (SELECT count(*) FROM \"Trade\")              AS trades,
    (SELECT count(*) FROM \"Quote\")              AS quotes,
    (SELECT count(*) FROM \"AuditEntry\")         AS audit_total,
    (SELECT count(*) FROM \"AuditEntry\" WHERE \"purgedAt\" IS NULL) AS audit_live;
"

# (b) Money invariants — sum of open-trade volume by tenant must be > 0
#     for any tenant that had open trades pre-drill.
psql "$TARGET_DB_URL" -tAc "
  SELECT \"tenantId\", count(*)::int, sum(volume)::numeric(18,2)
  FROM \"Trade\"
  WHERE status='OPEN'
  GROUP BY \"tenantId\"
  ORDER BY 1
  LIMIT 20;
"

# (c) Latest audit entry — should be within a few seconds of the
#     pre-drill capture window.
psql "$TARGET_DB_URL" -tAc "
  SELECT max(at) FROM \"AuditEntry\";
"

# (d) Schema sanity — Phase 2C tables must exist.
psql "$TARGET_DB_URL" -tAc "
  SELECT to_regclass('public.\"TenantBrandingVersion\"'),
         to_regclass('public.\"SwapApplication\"'),
         to_regclass('public.\"ReleaseNote\"'),
         to_regclass('public.\"PushSubscription\"');
"
```

For drills, paste the exact output into `#aeronex-incident` and into the
drill log doc. Mismatches against the pre-drill snapshot are the
*entire point* of running this drill — investigate every one.

---

## Step 9 — Application-level smoke

Point a throwaway API instance at the restored DB and run the smoke
suite. Do **not** point production traffic at the restored DB yet.

```bash
DATABASE_URL="$TARGET_DB_URL" \
NEXTAUTH_URL="http://localhost:3010" \
npm --prefix aeronex-api run start &

# Wait for /api/health to return 200, then:
bash REMEDIATION-PATCHES-2026-05-19/99-smoke-test.sh
bash REMEDIATION-PATCHES-2026-05-19/99b-phase-2a-smoke-test.sh
bash REMEDIATION-PATCHES-2026-05-19/99c-phase-2b-smoke-test.sh
```

Acceptance: all three smoke scripts exit 0.

---

## Step 10 — Cutover (real-incident mode only)

Skip for drills. For real incidents:

```bash
# Flip the application's DATABASE_URL to point at the restored cluster.
kubectl -n aeronex set env deploy/aeronex-api DATABASE_URL="$TARGET_DB_URL"
kubectl -n aeronex rollout status deploy/aeronex-api --timeout=5m

# Re-open writes.
kubectl -n aeronex set env deploy/aeronex-api MAINTENANCE_MODE-
psql "$TARGET_DB_URL" -c "ALTER SYSTEM SET default_transaction_read_only = off; SELECT pg_reload_conf();"
```

Observe `/api/sla/summary` for 15 minutes. If `apiUptime24h`, `tradeErrPct24h`,
or `openIncidents` drift outside SLO, roll back by pointing
`DATABASE_URL` at the previous endpoint (which we deliberately left
running, read-only, in Step 1).

---

## Step 11 — Close out

Drill mode:

```bash
curl -fsS -X POST "$AERONEX_API/api/audit/manual-entry" \
  -H "Authorization: Bearer $INFRAOS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"DR_DRILL_END","severity":"INFO","targetType":"PLATFORM","targetId":"aeronex-prod","payload":{"rtoSec":'"$RTO_SECONDS"',"backupKey":"'"$BACKUP_KEY"'"}}'
```

Real-incident mode:
- File the SEV1 postmortem within 48 hours.
- Update this runbook with anything we learned.
- Verify WAL archive is healthy on the new primary before standing down.

In both modes:
- Drop the temporary DB on `aeronex-dr` (drill) or terminate the old
  primary (incident).
- Post end timestamp + RTO in `#aeronex-incident`.
- Update the "Last DR drill" SLA tile in InfraOS.

---

## Rollback / abort

If you discover the drill is causing production impact (it should not, but
e.g. a misconfigured kubectl context):

1. Immediately revert any `kubectl set env` you ran in Step 10.
2. Restore the production primary's `default_transaction_read_only = off`.
3. Post `ABORT` in `#aeronex-incident` with timestamp.
4. File a SEV2 — even a near-miss is worth a postmortem.

---

## Escalation path

| Severity | Who | When |
|---|---|---|
| Backup SHA mismatch | Platform lead | Immediately |
| pg_restore non-zero exit | Platform lead + DBA | Immediately |
| Step 8 row-count drift > 0.1% | Platform lead | Within 15 min |
| RTO clock crosses 60 min | VP Engineering | Immediately |
| RTO clock crosses 90 min | CTO + customer comms | Immediately |

Phone tree lives in `1Password → Platform → DR Phone Tree`.

---

## Appendix A — Why each step exists

- **Step 1**: We need an unambiguous bracket in the audit log so the
  "Last DR drill" tile can find it.
- **Step 3 SHA**: Silent backup corruption is one of the few failure modes
  that genuinely loses us the company. Always verify.
- **Step 4 DROP**: Restoring on top of an existing database silently merges
  rows. Always restore into an empty target.
- **Step 5 `--exit-on-error`**: pg_restore by default keeps going past
  errors. That is the wrong default for us.
- **Step 8 row-count anchors**: Catches the case where the backup
  *technically* restored but a table is missing or empty.
- **Step 9 smoke**: Catches the case where data is fine but a permission,
  extension, or function is missing.
- **Step 10 rollback**: The old primary stays running, read-only, for 24h
  after cutover. This is intentional.

---

## Appendix B — Tools

See `tools/backup-restore-drill.sh` (same patch) for a non-interactive
wrapper that drives Steps 1–9 end-to-end against `aeronex-dr`. It is what
the monthly scheduled drill runs.

---

*This runbook is reviewed every quarter by the Platform team. Last
review: 2026-05-19. Next review: 2026-08-19.*
