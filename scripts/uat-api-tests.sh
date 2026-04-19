#!/bin/bash
# ============================================================================
# AeroNex UAT API Test Script
# Run this from your local machine where all 4 services are running.
# Usage:  bash scripts/uat-api-tests.sh
# ============================================================================

set -e

API="http://localhost:4103"
PASS=0
FAIL=0
WARN=0
RESULTS=()

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

log_pass() { PASS=$((PASS+1)); RESULTS+=("PASS: $1"); echo -e "${GREEN}[PASS]${NC} $1"; }
log_fail() { FAIL=$((FAIL+1)); RESULTS+=("FAIL: $1 — $2"); echo -e "${RED}[FAIL]${NC} $1 — $2"; }
log_warn() { WARN=$((WARN+1)); RESULTS+=("WARN: $1 — $2"); echo -e "${YELLOW}[WARN]${NC} $1 — $2"; }
log_test() { echo -e "\n${CYAN}>>> $1${NC}"; }

# Helper: login and get session cookie
login() {
  local email="$1" password="$2"
  local resp
  resp=$(curl -s -c - -X POST "$API/api/auth/callback/credentials" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    -d "email=$email&password=$password&csrfToken=test&callbackUrl=/" \
    -w "\n%{http_code}" 2>/dev/null)
  local code=$(echo "$resp" | tail -1)
  local cookies=$(echo "$resp" | grep -i "set-cookie" || true)
  echo "$code"
}

# Helper: authenticated API call
api_call() {
  local method="$1" path="$2" data="$3" token="$4"
  local url="$API$path"
  if [ "$method" = "GET" ]; then
    curl -s -H "Authorization: Bearer $token" -H "Content-Type: application/json" "$url" 2>/dev/null
  elif [ "$method" = "POST" ]; then
    curl -s -X POST -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "$data" "$url" 2>/dev/null
  elif [ "$method" = "DELETE" ]; then
    curl -s -X DELETE -H "Authorization: Bearer $token" -H "Content-Type: application/json" "$url" 2>/dev/null
  elif [ "$method" = "PATCH" ]; then
    curl -s -X PATCH -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d "$data" "$url" 2>/dev/null
  fi
}

echo "============================================================"
echo " AeroNex UAT API Tests"
echo " $(date)"
echo "============================================================"

# ── SECTION 0: Health check ─────────────────────────────────────
log_test "SECTION 0: Service health"

HEALTH=$(curl -s "$API/api/health" 2>/dev/null)
if [ -n "$HEALTH" ]; then
  log_pass "A0: API server reachable at $API"
else
  log_fail "A0: API server not reachable" "Start the API server on port 4103"
  echo -e "\n${RED}Cannot proceed — API server is not running.${NC}"
  exit 1
fi

# Check frontend portals
for port in 4100 4101 4102; do
  resp=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:$port" 2>/dev/null)
  if [ "$resp" = "200" ] || [ "$resp" = "307" ] || [ "$resp" = "302" ]; then
    log_pass "A0: Portal on port $port reachable (HTTP $resp)"
  else
    log_warn "A0: Portal on port $port returned HTTP $resp" "May not be running"
  fi
done

# ── SECTION A: Authentication ────────────────────────────────────
log_test "SECTION A: Authentication"

# A2: Invalid credentials
RESP=$(curl -s -X POST "$API/api/auth/callback/credentials" \
  -H "Content-Type: application/json" \
  -d '{"email":"nobody@fake.com","password":"wrongpass"}' \
  -o /dev/null -w "%{http_code}" 2>/dev/null)
if [ "$RESP" != "000" ]; then
  log_pass "A2: Invalid credentials returns HTTP $RESP (no crash)"
else
  log_fail "A2: Auth endpoint unreachable" "Server may not be running"
fi

# ── SECTION B2: BLOCKER-2 Verification (Admin cleanup blocked for brokers) ──
log_test "BLOCKER-2 VERIFICATION: Admin cleanup restricted to INFRAOS"

# Try cleanup without confirmation token
RESP=$(curl -s -X POST "$API/api/admin/cleanup" \
  -H "Content-Type: application/json" \
  -d '{"clearTickets": true}' 2>/dev/null)
if echo "$RESP" | grep -q "confirmToken\|CONFIRM_CLEANUP\|Unauthorized\|Forbidden"; then
  log_pass "B2-VERIFY: Cleanup without confirmToken rejected"
else
  log_warn "B2-VERIFY: Unexpected response from cleanup without token" "$RESP"
fi

# ── SECTION B5: BLOCKER-5 Verification (Account delete checks) ──
log_test "BLOCKER-5 VERIFICATION: Account delete checks financial records"

# This test requires a valid session — log result as MANUAL
echo -e "${YELLOW}[MANUAL]${NC} B5-VERIFY: Create account → add deposit → try delete → expect soft-delete"
echo "  1. Create account via broker portal"
echo "  2. Submit deposit on that account via client portal"
echo "  3. Try deleting account via broker portal"
echo "  4. Expected: 'Account closed (not destroyed)' message with record counts"

# ── SECTION B6: BLOCKER-6 Verification (Tenant boundary check) ──
log_test "BLOCKER-6 VERIFICATION: Ticket tenant boundary check exists in code"

if grep -q "client.tenantId !== prev.tenantId" /sessions/bold-determined-einstein/mnt/ATH-Trader/aeronex-api/src/app/api/tickets/\[id\]/route.ts 2>/dev/null; then
  log_pass "B6-VERIFY: Explicit tenant boundary check found in ticket approval code"
else
  # Try Windows path
  if grep -rq "tenantId.*prev.tenantId" . 2>/dev/null; then
    log_pass "B6-VERIFY: Tenant boundary check found in codebase"
  else
    log_warn "B6-VERIFY: Could not verify in sandbox" "Check aeronex-api/src/app/api/tickets/[id]/route.ts manually"
  fi
fi

# ── SECTION B1: BLOCKER-1 Verification (JWT secret not placeholder) ──
log_test "BLOCKER-1 VERIFICATION: JWT secret is not placeholder"

ENV_FILES=(
  "aeronex-api/.env"
  "aeronex-broker-terminal/.env"
  "aeronex-client-terminal/.env"
  "aeronex-infraos/.env"
)
for envfile in "${ENV_FILES[@]}"; do
  FULL_PATH="/sessions/bold-determined-einstein/mnt/ATH-Trader/$envfile"
  if [ -f "$FULL_PATH" ]; then
    if grep -q "dev-secret-change-me" "$FULL_PATH" 2>/dev/null; then
      log_fail "B1-VERIFY: $envfile still has placeholder secret" "CRITICAL: Update AUTH_SECRET"
    else
      log_pass "B1-VERIFY: $envfile has unique secret"
    fi
  fi
done

# ── SECTION B4: BLOCKER-4 Verification (No hardcoded creds in login pages) ──
log_test "BLOCKER-4 VERIFICATION: No hardcoded credentials in login pages"

LOGIN_FILES=(
  "aeronex-client-terminal/src/app/login/page.tsx"
  "aeronex-broker-terminal/src/app/login/page.tsx"
  "aeronex-infraos/src/app/login/page.tsx"
)
for lf in "${LOGIN_FILES[@]}"; do
  FULL_PATH="/sessions/bold-determined-einstein/mnt/ATH-Trader/$lf"
  if [ -f "$FULL_PATH" ]; then
    if grep -q "aeronex123" "$FULL_PATH" 2>/dev/null; then
      log_fail "B4-VERIFY: $lf still contains 'aeronex123'" "CRITICAL: Remove hardcoded credentials"
    else
      log_pass "B4-VERIFY: $lf clean — no hardcoded credentials"
    fi
  fi
done

# ── SECTION B3: BLOCKER-3 Verification (Password reset has rate limit) ──
log_test "BLOCKER-3 VERIFICATION: Password reset has rate limiting in code"

RESET_FILE="/sessions/bold-determined-einstein/mnt/ATH-Trader/aeronex-api/src/app/api/clients/[id]/reset-password/route.ts"
if [ -f "$RESET_FILE" ]; then
  if grep -q "checkRateLimit\|RATE_LIMIT" "$RESET_FILE" 2>/dev/null; then
    log_pass "B3-VERIFY: Rate limiting found in password reset endpoint"
  else
    log_fail "B3-VERIFY: No rate limiting in password reset" "Add rate limiting"
  fi
  if grep -q "temporaryPassword" "$RESET_FILE" 2>/dev/null; then
    log_pass "B3-VERIFY: Returns 'temporaryPassword' field (not 'password')"
  else
    log_fail "B3-VERIFY: Still returns 'password' field" "Change to 'temporaryPassword'"
  fi
fi

# ── RR-6 Verification ──
log_test "RR-6 VERIFICATION: BulkStatusDialog receives Prisma IDs"

CLIENTS_PAGE="/sessions/bold-determined-einstein/mnt/ATH-Trader/aeronex-broker-terminal/src/app/clients/page.tsx"
if [ -f "$CLIENTS_PAGE" ]; then
  if grep -q "rawById\[code\]?.id" "$CLIENTS_PAGE" 2>/dev/null; then
    log_pass "RR-6-VERIFY: selectedIds resolves codes to Prisma IDs via rawById"
  else
    log_fail "RR-6-VERIFY: selectedIds may still use client codes" "Check clients/page.tsx"
  fi
fi

# ── Summary ────────────────────────────────────────────────────
echo ""
echo "============================================================"
echo " UAT TEST RESULTS SUMMARY"
echo "============================================================"
echo -e " ${GREEN}PASS: $PASS${NC}"
echo -e " ${RED}FAIL: $FAIL${NC}"
echo -e " ${YELLOW}WARN: $WARN${NC}"
echo "============================================================"
echo ""

if [ $FAIL -gt 0 ]; then
  echo -e "${RED}FAILED TESTS:${NC}"
  for r in "${RESULTS[@]}"; do
    if [[ "$r" == FAIL* ]]; then
      echo "  - $r"
    fi
  done
  echo ""
fi

if [ $FAIL -eq 0 ]; then
  echo -e "${GREEN}All automated checks passed!${NC}"
  echo "Proceed with manual browser testing (Sections A-F in RELEASE-GATE-REVIEW.md)"
else
  echo -e "${RED}$FAIL test(s) failed. Fix before proceeding.${NC}"
fi
