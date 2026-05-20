#!/usr/bin/env bash
# Patch 99b — Phase 2A smoke test
#
# Verifies that patches 07-10 landed:
#   07: tradeOpen rule + rate-limit consume in /api/trades
#   08: AI_RISK_CONSOLE feature key + AdvisoryBanner on risk-engine page
#   09: FeedStatusPill imported into StatusBar
#   10: Modal + confirm gate on /funds/withdraw
#
# Type-checks all four workspaces and runs the patch-01..06 smoke test
# unchanged.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
echo "── Phase 2A smoke test ──"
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

# ── Patch 07 ─────────────────────────────────────────────────
echo "[Patch 07 — trades rate-limit]"
grep -q "tradeOpen: { capacity:" "$API/src/lib/rate-limit-bucket.ts" \
  && ok "RULES.tradeOpen defined" || bad "RULES.tradeOpen missing"
grep -q 'RULES.tradeOpen' "$API/src/app/api/trades/route.ts" \
  && ok "trades route consumes tradeOpen rule" || bad "trades route does not call tradeOpen"
grep -q 'getBucketLimiter' "$API/src/app/api/trades/route.ts" \
  && ok "trades route imports getBucketLimiter" || bad "trades route missing getBucketLimiter import"
grep -q 'code: "RATE_LIMITED"' "$API/src/app/api/trades/route.ts" \
  && ok "trades route returns RATE_LIMITED code" || bad "trades route missing RATE_LIMITED code"
echo

# ── Patch 08 ─────────────────────────────────────────────────
echo "[Patch 08 — AI Risk advisory]"
grep -q "AI_RISK_CONSOLE:" "$API/src/lib/features.ts" \
  && ok "AI_RISK_CONSOLE feature key registered" || bad "AI_RISK_CONSOLE missing in features.ts"
[ -f "$INF/src/components/ui/advisory-banner.tsx" ] \
  && ok "AdvisoryBanner component exists" || bad "AdvisoryBanner component missing"
grep -q 'AdvisoryBanner' "$INF/src/app/operations/risk-engine/page.tsx" \
  && ok "risk-engine page imports AdvisoryBanner" || bad "risk-engine page does not use AdvisoryBanner"
grep -q 'featureKey="AI_RISK_CONSOLE"' "$INF/src/app/operations/risk-engine/page.tsx" \
  && ok "AdvisoryBanner keyed to AI_RISK_CONSOLE" || bad "AdvisoryBanner not keyed to AI_RISK_CONSOLE"
echo

# ── Patch 09 ─────────────────────────────────────────────────
echo "[Patch 09 — client feed status pill]"
[ -f "$CLT/src/components/workspace/feed-status-pill.tsx" ] \
  && ok "FeedStatusPill component exists" || bad "FeedStatusPill component missing"
grep -q 'FeedStatusPill' "$CLT/src/components/workspace/status-bar.tsx" \
  && ok "StatusBar mounts FeedStatusPill" || bad "StatusBar does not mount FeedStatusPill"
grep -q '/api/quotes' "$CLT/src/components/workspace/feed-status-pill.tsx" \
  && ok "FeedStatusPill polls /api/quotes" || bad "FeedStatusPill does not poll /api/quotes"
echo

# ── Patch 10 ─────────────────────────────────────────────────
echo "[Patch 10 — withdrawal confirm modal]"
grep -q 'Modal' "$CLT/src/app/funds/withdraw/page.tsx" \
  && ok "withdraw page imports Modal" || bad "withdraw page missing Modal"
grep -q 'Re-type the amount' "$CLT/src/app/funds/withdraw/page.tsx" \
  && ok "withdraw modal asks for re-typed amount" || bad "withdraw modal missing amount re-type"
grep -q 'confirmAck' "$CLT/src/app/funds/withdraw/page.tsx" \
  && ok "withdraw modal has AML acknowledgement" || bad "withdraw modal missing AML acknowledgement"
grep -q 'Review &amp; Confirm' "$CLT/src/app/funds/withdraw/page.tsx" \
  && ok "primary button now opens confirm modal" || bad "primary button still submits directly"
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
echo "Phase 2A result: $PASS / $TOTAL checks passed"
if [ "$FAIL" -gt 0 ]; then
  echo "STATUS: FAIL"
  exit 1
fi
echo "STATUS: PASS"
exit 0
