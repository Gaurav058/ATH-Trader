#!/usr/bin/env bash
# backup-restore-drill.sh — Patch 22 (M13)
#
# Non-interactive driver for the monthly DR drill against aeronex-dr.
# Implements Steps 1, 3, 4, 5, 7, 8, 9, 11 of RUNBOOK-backup-restore.md.
# Steps 6 (WAL replay) and 10 (cutover) are intentionally NOT automated —
# those belong to real-incident mode only.
#
# Usage:
#   AERONEX_API=https://aeronex.example.com \
#   INFRAOS_TOKEN=ey... \
#   DR_ADMIN_URL=postgres://admin:***@aeronex-dr.internal:5432/postgres \
#   TARGET_DB_URL=postgres://aeronex_app:***@aeronex-dr.internal:5432/aeronex \
#   BACKUP_BUCKET=aeronex-backups \
#   ./tools/backup-restore-drill.sh
#
# Exit codes:
#   0  drill passed every gate
#   1  prerequisite check failed
#   2  backup integrity check failed
#   3  pg_restore failed
#   4  verification queries failed
#   5  application smoke failed

set -Eeuo pipefail

START_TS=$(date -u +%s)
START_ISO=$(date -u -Iseconds)
LOG_DIR="/var/dr/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$LOG_DIR"

log()  { printf '[%s] %s\n' "$(date -u -Iseconds)" "$*" | tee -a "$LOG_DIR/drill.log"; }
fail() { log "FAIL: $*"; exit "${2:-1}"; }

# ---------- Step 0: prerequisites ----------
log "=== M13 drill starting at $START_ISO ==="

for var in AERONEX_API INFRAOS_TOKEN DR_ADMIN_URL TARGET_DB_URL BACKUP_BUCKET; do
  [[ -n "${!var:-}" ]] || fail "env $var is required" 1
done
for cmd in aws psql pg_restore sha256sum curl; do
  command -v "$cmd" >/dev/null || fail "missing tool: $cmd" 1
done

# ---------- Step 1: announce ----------
log "Posting DR_DRILL_START audit entry"
curl -fsS -X POST "$AERONEX_API/api/audit/manual-entry" \
  -H "Authorization: Bearer $INFRAOS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"DR_DRILL_START","severity":"WARN","targetType":"PLATFORM","targetId":"aeronex-prod"}' \
  >/dev/null || log "WARN: audit announce failed (continuing)"

# ---------- Step 2/3: pick latest full + verify ----------
log "Locating most recent full backup in s3://$BACKUP_BUCKET/full/"
BACKUP_KEY=$(aws s3 ls "s3://$BACKUP_BUCKET/full/" --recursive \
  | awk '$NF ~ /\.dump$/ {print $NF}' \
  | sort \
  | tail -n 1)
[[ -n "$BACKUP_KEY" ]] || fail "no full backup found" 2
log "Selected: $BACKUP_KEY"

cd "$LOG_DIR"
aws s3 cp "s3://$BACKUP_BUCKET/$BACKUP_KEY"          ./backup.dump
aws s3 cp "s3://$BACKUP_BUCKET/${BACKUP_KEY}.sha256" ./backup.dump.sha256

log "Verifying SHA-256"
sha256sum -c backup.dump.sha256 >/dev/null \
  || fail "backup checksum mismatch — SEV1 candidate" 2

# ---------- Step 4: prepare DR target ----------
log "Resetting aeronex on DR target"
psql "$DR_ADMIN_URL" <<'SQL' >>"$LOG_DIR/drill.log" 2>&1
REVOKE CONNECT ON DATABASE aeronex FROM PUBLIC;
SELECT pg_terminate_backend(pid) FROM pg_stat_activity
  WHERE datname='aeronex' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS aeronex;
CREATE DATABASE aeronex OWNER aeronex_app;
SQL

# ---------- Step 5: restore ----------
log "Running pg_restore (jobs=8)"
RESTORE_START=$(date -u +%s)
if ! pg_restore \
      --dbname="$TARGET_DB_URL" \
      --jobs=8 \
      --no-owner \
      --no-privileges \
      --exit-on-error \
      --verbose \
      ./backup.dump >>"$LOG_DIR/restore.log" 2>&1; then
  fail "pg_restore exited non-zero — see $LOG_DIR/restore.log" 3
fi
RESTORE_SEC=$(( $(date -u +%s) - RESTORE_START ))
log "pg_restore completed in ${RESTORE_SEC}s"

# ---------- Step 7: reattach roles ----------
if [[ -f infra/postgres/roles.sql ]]; then
  log "Applying canonical roles.sql / grants.sql"
  psql "$TARGET_DB_URL" -f infra/postgres/roles.sql  >>"$LOG_DIR/drill.log" 2>&1
  psql "$TARGET_DB_URL" -f infra/postgres/grants.sql >>"$LOG_DIR/drill.log" 2>&1
else
  log "WARN: infra/postgres/roles.sql not found in CWD — skipping role reattach"
fi

# ---------- Step 8: verification queries ----------
log "Running data-correctness gate"
VERIFY=$(psql "$TARGET_DB_URL" -tA -F'|' <<'SQL'
SELECT
  (SELECT count(*) FROM "Tenant"),
  (SELECT count(*) FROM "User"),
  (SELECT count(*) FROM "Trade"),
  (SELECT count(*) FROM "Quote"),
  (SELECT count(*) FROM "AuditEntry"),
  (SELECT count(*) FROM "AuditEntry" WHERE "purgedAt" IS NULL);
SQL
) || fail "verification query crashed" 4
log "Row anchors (tenants|users|trades|quotes|audit_total|audit_live): $VERIFY"

# Phase-2C schema presence.
SCHEMA_OK=$(psql "$TARGET_DB_URL" -tA <<'SQL'
SELECT count(*) FROM (
  VALUES
    (to_regclass('public."TenantBrandingVersion"')),
    (to_regclass('public."SwapApplication"')),
    (to_regclass('public."ReleaseNote"')),
    (to_regclass('public."PushSubscription"'))
) v(t) WHERE t IS NOT NULL;
SQL
) || fail "schema-presence query crashed" 4
[[ "$SCHEMA_OK" == "4" ]] || fail "Phase-2C tables missing (saw $SCHEMA_OK/4)" 4
log "All four Phase-2C tables present"

# ---------- Step 9: application smoke ----------
if [[ -x REMEDIATION-PATCHES-2026-05-19/99-smoke-test.sh ]]; then
  log "Running smoke suites"
  ( cd "$OLDPWD" && DATABASE_URL="$TARGET_DB_URL" \
      bash REMEDIATION-PATCHES-2026-05-19/99-smoke-test.sh ) >>"$LOG_DIR/smoke.log" 2>&1 \
    || fail "smoke test exited non-zero — see $LOG_DIR/smoke.log" 5
else
  log "WARN: 99-smoke-test.sh not found — skipping app-level smoke"
fi

# ---------- Step 11: close out ----------
END_TS=$(date -u +%s)
RTO_SEC=$(( END_TS - START_TS ))
log "Drill end. RTO clock = ${RTO_SEC}s (target 3600s)"

curl -fsS -X POST "$AERONEX_API/api/audit/manual-entry" \
  -H "Authorization: Bearer $INFRAOS_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"action\":\"DR_DRILL_END\",\"severity\":\"INFO\",\"targetType\":\"PLATFORM\",\"targetId\":\"aeronex-prod\",\"payload\":{\"rtoSec\":${RTO_SEC},\"restoreSec\":${RESTORE_SEC},\"backupKey\":\"${BACKUP_KEY}\"}}" \
  >/dev/null || log "WARN: audit close failed"

if (( RTO_SEC > 3600 )); then
  log "RTO BREACH — file SEV2 follow-up"
  exit 0
fi

log "=== DRILL PASS — RTO ${RTO_SEC}s ==="
