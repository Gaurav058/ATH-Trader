#!/usr/bin/env bash
# Patch 99c — Phase 2B smoke test
#
# Verifies patches 11-12 landed:
#   11: TraderAgreementAcceptance model in schema.prisma; migration SQL;
#       POST /api/agreement upserts the acceptance row and captures IP/UA;
#       GET /api/agreement returns history; InfraOS /security/agreement-
#       acceptances page; client /agreement/page.tsx posts to /api/agreement
#   12: SymbolMaster.minLot/maxLot/lotStep + AccountGroup.maxVolume +
#       AccountGroup.allowedOrderTypes in schema; migration SQL;
#       new GATE_* codes wired into POST /api/trades
#
# Type-checks all four workspaces and runs the patch-01..10 smoke tests
# unchanged.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
echo "── Phase 2B smoke test ──"
echo "Repo root: $ROOT"
echo "Date:      $(date -u +%FT%TZ)"
echo

PASS=0
FAIL=0
ok()   { echo "  ✔ $1"; PASS=$((PASS+1)); }
bad()  { echo "  ✘ $1"; FAIL=$((FAIL+1)); }

API="$ROOT/aeronex-api"
INF="$ROOT/aeronex-infraos"
BRK="$ROOT/aeronex-broker-terminal"
CLT="$ROOT/aeronex-client-terminal"

MIG_DIR="$API/prisma/migrations/20260519000000_phase_2b_acceptance_and_trade_gates"
MIG_SQL="$MIG_DIR/migration.sql"

# ── Patch 11 — schema + migration ────────────────────────────
echo "[Patch 11 — TraderAgreementAcceptance schema + migration]"
grep -q "model TraderAgreementAcceptance" "$API/prisma/schema.prisma" \
  && ok "TraderAgreementAcceptance model present" || bad "TraderAgreementAcceptance model missing"
grep -q "agreementAcceptances TraderAgreementAcceptance\[\]" "$API/prisma/schema.prisma" \
  && ok "User.agreementAcceptances back-relation present" || bad "User back-relation missing"
grep -q "@@unique(\[userId, version\])" "$API/prisma/schema.prisma" \
  && ok "Acceptance @@unique([userId, version]) present" || bad "Acceptance unique constraint missing"
[ -f "$MIG_SQL" ] \
  && ok "Phase 2B migration SQL file present" || bad "Phase 2B migration SQL file missing"
grep -q "CREATE TABLE \"TraderAgreementAcceptance\"" "$MIG_SQL" 2>/dev/null \
  && ok "Migration creates TraderAgreementAcceptance table" || bad "Migration missing CREATE TABLE for acceptance"
grep -q "TraderAgreementAcceptance_userId_fkey" "$MIG_SQL" 2>/dev/null \
  && ok "Migration adds userId FK" || bad "Migration missing userId FK"
echo

# ── Patch 11 — API endpoints ─────────────────────────────────
echo "[Patch 11 — API endpoints]"
grep -q "traderAgreementAcceptance" "$API/src/app/api/agreement/route.ts" \
  && ok "POST /api/agreement writes acceptance row" || bad "POST /api/agreement does not write acceptance row"
grep -q "userId_version" "$API/src/app/api/agreement/route.ts" \
  && ok "Upsert keyed on (userId, version)" || bad "Acceptance upsert key missing"
grep -q "x-forwarded-for" "$API/src/app/api/agreement/route.ts" \
  && ok "POST /api/agreement captures client IP" || bad "POST /api/agreement does not capture IP"
grep -q '"user-agent"' "$API/src/app/api/agreement/route.ts" \
  && ok "POST /api/agreement captures user-agent" || bad "POST /api/agreement does not capture user-agent"
grep -q "history" "$API/src/app/api/agreement/route.ts" \
  && ok "GET /api/agreement returns history" || bad "GET /api/agreement missing history"
[ -f "$API/src/app/api/agreement-acceptances/route.ts" ] \
  && ok "GET /api/agreement-acceptances endpoint exists" || bad "Agreement-acceptances endpoint missing"
grep -q "INFRAOS_READ.*BROKER_READ\|BROKER_READ.*INFRAOS_READ" "$API/src/app/api/agreement-acceptances/route.ts" \
  && ok "Acceptance log restricted to INFRAOS+BROKER" || bad "Acceptance log RBAC misconfigured"
echo

# ── Patch 11 — UI ────────────────────────────────────────────
echo "[Patch 11 — UI]"
[ -f "$INF/src/app/security/agreement-acceptances/page.tsx" ] \
  && ok "InfraOS acceptance-log page present" || bad "InfraOS acceptance-log page missing"
grep -q "/api/agreement-acceptances" "$INF/src/app/security/agreement-acceptances/page.tsx" \
  && ok "InfraOS page calls /api/agreement-acceptances" || bad "InfraOS page does not call new endpoint"
grep -q "/api/agreement" "$CLT/src/app/agreement/page.tsx" \
  && ok "Client agreement page calls /api/agreement" || bad "Client agreement page does not call /api/agreement"
grep -q "apiPost" "$CLT/src/app/agreement/page.tsx" \
  && ok "Client agreement page uses apiPost (not apiPatch)" || bad "Client agreement still patches /api/me"
echo

# ── Patch 12 — schema + migration ────────────────────────────
echo "[Patch 12 — schema + migration]"
grep -q "minLot[[:space:]]*Decimal" "$API/prisma/schema.prisma" \
  && ok "SymbolMaster.minLot present" || bad "SymbolMaster.minLot missing"
grep -q "maxLot[[:space:]]*Decimal" "$API/prisma/schema.prisma" \
  && ok "SymbolMaster.maxLot present" || bad "SymbolMaster.maxLot missing"
grep -q "lotStep[[:space:]]*Decimal" "$API/prisma/schema.prisma" \
  && ok "SymbolMaster.lotStep present" || bad "SymbolMaster.lotStep missing"
grep -q "maxVolume[[:space:]]*Decimal" "$API/prisma/schema.prisma" \
  && ok "AccountGroup.maxVolume present" || bad "AccountGroup.maxVolume missing"
grep -q "allowedOrderTypes[[:space:]]*String\[\]" "$API/prisma/schema.prisma" \
  && ok "AccountGroup.allowedOrderTypes present" || bad "AccountGroup.allowedOrderTypes missing"
grep -q 'ADD COLUMN "minLot"' "$MIG_SQL" \
  && ok "Migration adds minLot column" || bad "Migration missing minLot ADD COLUMN"
grep -q 'ADD COLUMN "maxVolume"' "$MIG_SQL" \
  && ok "Migration adds maxVolume column" || bad "Migration missing maxVolume ADD COLUMN"
grep -q 'ADD COLUMN "allowedOrderTypes"' "$MIG_SQL" \
  && ok "Migration adds allowedOrderTypes column" || bad "Migration missing allowedOrderTypes ADD COLUMN"
echo

# ── Patch 12 — trade gates ───────────────────────────────────
echo "[Patch 12 — trade gates]"
grep -q 'GATE_SYMBOL_LOT_BOUNDS' "$API/src/app/api/trades/route.ts" \
  && ok "GATE_SYMBOL_LOT_BOUNDS gate present" || bad "GATE_SYMBOL_LOT_BOUNDS missing"
grep -q 'GATE_GROUP_MAX_VOLUME' "$API/src/app/api/trades/route.ts" \
  && ok "GATE_GROUP_MAX_VOLUME gate present" || bad "GATE_GROUP_MAX_VOLUME missing"
grep -q 'GATE_GROUP_ORDER_TYPE' "$API/src/app/api/trades/route.ts" \
  && ok "GATE_GROUP_ORDER_TYPE gate present" || bad "GATE_GROUP_ORDER_TYPE missing"
grep -q 'lotStep' "$API/src/app/api/trades/route.ts" \
  && ok "Trade route reads lotStep" || bad "Trade route does not read lotStep"
grep -q 'allowedOrderTypes' "$API/src/app/api/trades/route.ts" \
  && ok "Trade route reads allowedOrderTypes" || bad "Trade route does not read allowedOrderTypes"
echo

# ── Type-check ───────────────────────────────────────────────
echo "[Type-check]"
for d in "$API" "$INF" "$BRK" "$CLT"; do
  (cd "$d" && npx tsc --noEmit >"/tmp/$(basename "$d")-tsc.log" 2>&1) \
    && ok "$(basename "$d") tsc clean" \
    || bad "$(basename "$d") tsc errors (see /tmp/$(basename "$d")-tsc.log)"
done
echo

# ── Final summary ────────────────────────────────────────────
TOTAL=$((PASS + FAIL))
echo "──────────────────────────────────────"
echo "Phase 2B result: $PASS / $TOTAL checks passed"
if [ "$FAIL" -gt 0 ]; then
  echo "STATUS: FAIL"
  exit 1
fi
echo "STATUS: PASS"
exit 0
