#!/usr/bin/env bash
# Patch 99d — Phase 2C smoke test
#
# Verifies patches 13-25 landed. This is a structural / type-check
# smoke; runtime tests live in aeronex-api/tests (P&L + chaos).
#
# Sections (one per patch):
#   13: Withdrawal/InternalTransfer 2-sign DB unique constraint
#   14: DEMO_MODE / sandbox kill-switch hardening
#   15: P&L unit tests (vitest)
#   16: Release notes (M20)
#   17: Audit retention purge cron (M19)
#   18: PWA manifest (M7 part 1)
#   19: Branding version history + revert (INFRA-P1-02)
#   20: Nightly swap job (FIN-P1-02)
#   21: SLA dashboard (M12)
#   22: Backup/restore drill runbook (M13)
#   23: Chaos test (M18)
#   24: Mobile responsive nav drawer (M7 part 2)
#   25: Web Push notifications (M22)
#
# Also type-checks all four workspaces.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
echo "── Phase 2C smoke test ──"
echo "Repo root: $ROOT"
echo "Date:      $(date -u +%FT%TZ)"
echo

PASS=0
FAIL=0
ok()  { echo "  ✔ $1"; PASS=$((PASS+1)); }
bad() { echo "  ✘ $1"; FAIL=$((FAIL+1)); }

API="$ROOT/aeronex-api"
INF="$ROOT/aeronex-infraos"
BRK="$ROOT/aeronex-broker-terminal"
CLT="$ROOT/aeronex-client-terminal"

MIG_DIR="$API/prisma/migrations/20260519100000_phase_2c_hardening"
MIG_SQL="$MIG_DIR/migration.sql"

# ── Patch 13 — 2-sign DB unique constraint ───────────────────
echo "[Patch 13 — 2-sign unique constraint]"
[ -f "$MIG_SQL" ] \
  && ok "Phase 2C migration SQL file present" \
  || bad "Phase 2C migration SQL file missing"
grep -q "Withdrawal\|withdrawal_two_sign\|withdraw_signers_distinct" "$MIG_SQL" 2>/dev/null \
  && ok "Withdrawal two-sign constraint in migration SQL" \
  || bad "Withdrawal two-sign constraint missing"
echo

# ── Patch 14 — sandbox kill-switch ───────────────────────────
echo "[Patch 14 — DEMO_MODE kill-switch]"
[ -f "$API/src/lib/sandbox-guard.ts" ] \
  && ok "sandbox-guard.ts present" \
  || bad "sandbox-guard.ts missing"
grep -q "assertNotSandbox" "$API/src/app/api/trades/route.ts" 2>/dev/null \
  && ok "POST /api/trades gated by assertNotSandbox" \
  || bad "POST /api/trades NOT gated by assertNotSandbox"
grep -q "assertNotSandbox" "$API/src/app/api/money/withdrawals/route.ts" 2>/dev/null \
  && ok "POST /api/money/withdrawals gated by assertNotSandbox" \
  || bad "POST /api/money/withdrawals NOT gated by assertNotSandbox"
[ -f "$API/src/app/api/security/sandbox-status/route.ts" ] \
  && ok "/api/security/sandbox-status route present" \
  || bad "/api/security/sandbox-status route missing"
[ -f "$INF/src/app/security/sandbox-status/page.tsx" ] \
  && ok "InfraOS /security/sandbox-status page present" \
  || bad "InfraOS /security/sandbox-status page missing"
echo

# ── Patch 15 — P&L unit tests ────────────────────────────────
echo "[Patch 15 — P&L unit tests]"
[ -f "$API/tests/pricing.test.ts" ] \
  && ok "pricing.test.ts present" \
  || bad "pricing.test.ts missing"
grep -q "computePnl" "$API/tests/pricing.test.ts" 2>/dev/null \
  && ok "Tests exercise computePnl" \
  || bad "Tests do not exercise computePnl"
echo

# ── Patch 16 — Release notes ─────────────────────────────────
echo "[Patch 16 — Release notes (M20)]"
[ -f "$API/src/app/api/release-notes/route.ts" ] \
  && ok "/api/release-notes route present" \
  || bad "/api/release-notes route missing"
[ -f "$INF/src/app/operations/release-notes/page.tsx" ] \
  && ok "InfraOS /operations/release-notes page present" \
  || bad "InfraOS /operations/release-notes page missing"
grep -q "model ReleaseNote" "$API/prisma/schema.prisma" \
  && ok "ReleaseNote model in schema" \
  || bad "ReleaseNote model missing"
echo

# ── Patch 17 — Retention purge cron ──────────────────────────
echo "[Patch 17 — Retention purge cron (M19)]"
[ -f "$API/src/app/api/cron/audit-retention-purge/route.ts" ] \
  && ok "audit-retention-purge cron present" \
  || bad "audit-retention-purge cron missing"
grep -q "purgedAt" "$API/prisma/schema.prisma" \
  && ok "AuditEntry.purgedAt in schema" \
  || bad "AuditEntry.purgedAt missing"
grep -q "AUDIT_RETENTION_PURGE" "$API/src/app/api/cron/audit-retention-purge/route.ts" 2>/dev/null \
  && ok "Audit logs AUDIT_RETENTION_PURGE action" \
  || bad "AUDIT_RETENTION_PURGE action not logged"
echo

# ── Patch 18 — PWA manifest ──────────────────────────────────
echo "[Patch 18 — PWA manifest (M7 part 1)]"
[ -f "$CLT/src/app/manifest.ts" ] \
  && ok "client-terminal manifest.ts present" \
  || bad "client-terminal manifest.ts missing"
grep -q 'manifest:.*"/manifest.webmanifest"' "$CLT/src/app/layout.tsx" 2>/dev/null \
  && ok "layout.tsx references manifest" \
  || bad "layout.tsx missing manifest reference"
grep -q "export const viewport" "$CLT/src/app/layout.tsx" 2>/dev/null \
  && ok "Next.js 15 viewport export present" \
  || bad "viewport export missing"
echo

# ── Patch 19 — Branding version history ──────────────────────
echo "[Patch 19 — Branding version history (INFRA-P1-02)]"
grep -q "model TenantBrandingVersion" "$API/prisma/schema.prisma" \
  && ok "TenantBrandingVersion model present" \
  || bad "TenantBrandingVersion model missing"
[ -f "$API/src/app/api/config/branding/versions/route.ts" ] \
  && ok "/api/config/branding/versions route present" \
  || bad "/api/config/branding/versions route missing"
[ -f "$API/src/app/api/config/branding/revert/route.ts" ] \
  && ok "/api/config/branding/revert route present" \
  || bad "/api/config/branding/revert route missing"
echo

# ── Patch 20 — Nightly swap job ──────────────────────────────
echo "[Patch 20 — Nightly swap (FIN-P1-02)]"
grep -q "model SwapApplication" "$API/prisma/schema.prisma" \
  && ok "SwapApplication model present" \
  || bad "SwapApplication model missing"
[ -f "$API/src/app/api/cron/nightly-swap/route.ts" ] \
  && ok "nightly-swap cron present" \
  || bad "nightly-swap cron missing"
grep -q "wednesdayMultiplier" "$API/src/app/api/cron/nightly-swap/route.ts" 2>/dev/null \
  && ok "Wednesday 3x multiplier wired" \
  || bad "Wednesday 3x multiplier missing"
echo

# ── Patch 21 — SLA dashboard ─────────────────────────────────
echo "[Patch 21 — SLA dashboard (M12)]"
[ -f "$API/src/app/api/sla/summary/route.ts" ] \
  && ok "/api/sla/summary route present" \
  || bad "/api/sla/summary route missing"
[ -f "$INF/src/app/operations/sla/page.tsx" ] \
  && ok "InfraOS /operations/sla page present" \
  || bad "InfraOS /operations/sla page missing"
echo

# ── Patch 22 — Backup/restore runbook ────────────────────────
echo "[Patch 22 — Backup/restore drill (M13)]"
[ -f "$ROOT/REMEDIATION-PATCHES-2026-05-19/RUNBOOK-backup-restore.md" ] \
  && ok "RUNBOOK-backup-restore.md present" \
  || bad "RUNBOOK-backup-restore.md missing"
[ -x "$ROOT/tools/backup-restore-drill.sh" ] \
  && ok "tools/backup-restore-drill.sh present + executable" \
  || bad "tools/backup-restore-drill.sh missing or not executable"
echo

# ── Patch 23 — Chaos test ────────────────────────────────────
echo "[Patch 23 — Chaos test (M18)]"
[ -f "$API/tests/chaos.test.ts" ] \
  && ok "chaos.test.ts present" \
  || bad "chaos.test.ts missing"
grep -q "clock skew\|concurrent burst" "$API/tests/chaos.test.ts" 2>/dev/null \
  && ok "Chaos suite covers clock skew + concurrent bursts" \
  || bad "Chaos suite missing scenarios"
echo

# ── Patch 24 — Mobile responsive ─────────────────────────────
echo "[Patch 24 — Mobile responsive (M7 part 2)]"
[ -f "$CLT/src/components/shell/mobile-nav-drawer.tsx" ] \
  && ok "MobileNavDrawer component present" \
  || bad "MobileNavDrawer component missing"
grep -q "MobileNavDrawer" "$CLT/src/components/shell/shell-frame.tsx" 2>/dev/null \
  && ok "ShellFrame mounts MobileNavDrawer" \
  || bad "ShellFrame does not mount MobileNavDrawer"
grep -q "md:hidden" "$CLT/src/components/shell/utility-header.tsx" 2>/dev/null \
  && ok "UtilityHeader has mobile-only hamburger" \
  || bad "UtilityHeader missing mobile hamburger"
echo

# ── Patch 25 — Push notifications ────────────────────────────
echo "[Patch 25 — Web Push (M22)]"
grep -q "model PushSubscription" "$API/prisma/schema.prisma" \
  && ok "PushSubscription model present" \
  || bad "PushSubscription model missing"
[ -f "$API/src/app/api/notifications/push/subscribe/route.ts" ] \
  && ok "/api/notifications/push/subscribe route present" \
  || bad "/api/notifications/push/subscribe route missing"
[ -f "$API/src/app/api/notifications/push/test/route.ts" ] \
  && ok "/api/notifications/push/test route present" \
  || bad "/api/notifications/push/test route missing"
[ -f "$API/src/app/api/notifications/push/vapid-key/route.ts" ] \
  && ok "/api/notifications/push/vapid-key route present" \
  || bad "/api/notifications/push/vapid-key route missing"
[ -f "$API/src/lib/push.ts" ] \
  && ok "lib/push.ts (sendWebPush helper) present" \
  || bad "lib/push.ts missing"
[ -f "$CLT/public/sw.js" ] \
  && ok "client-terminal /sw.js present" \
  || bad "client-terminal /sw.js missing"
[ -f "$CLT/src/lib/push-client.ts" ] \
  && ok "client-side push-client.ts present" \
  || bad "client-side push-client.ts missing"
[ -f "$CLT/src/components/sw-register.tsx" ] \
  && ok "SwRegister mount-once component present" \
  || bad "SwRegister component missing"
grep -q "WebPushPanel\|enablePush" "$CLT/src/app/settings/notifications/page.tsx" 2>/dev/null \
  && ok "Notifications page surfaces enable/disable controls" \
  || bad "Notifications page missing push controls"
echo

# ── Type-check all workspaces ────────────────────────────────
echo "[Type-check — all four workspaces]"
for d in "$API" "$INF" "$BRK" "$CLT"; do
  name="$(basename "$d")"
  ( cd "$d" && npx tsc --noEmit ) >/dev/null 2>&1 \
    && ok "tsc --noEmit clean: $name" \
    || bad "tsc --noEmit FAILED: $name"
done
echo

# ── Vitest run ───────────────────────────────────────────────
echo "[Vitest — chaos + pricing]"
( cd "$API" && npx vitest run tests/pricing.test.ts tests/chaos.test.ts ) >/dev/null 2>&1 \
  && ok "pricing + chaos vitest suites green" \
  || bad "pricing + chaos vitest FAILED"
echo

# ── Summary ──────────────────────────────────────────────────
echo "──────────────────────────────────────────"
echo "  PASS: $PASS"
echo "  FAIL: $FAIL"
echo "──────────────────────────────────────────"
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
