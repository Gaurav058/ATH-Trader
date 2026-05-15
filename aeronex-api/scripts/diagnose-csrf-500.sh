#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# diagnose-csrf-500.sh
#
# When the three portals (broker 4100, client 4101, infraos 4102) report
#   "AeroNex API returned 500 on /api/auth/csrf"
# this script walks through the most common root causes in order and prints
# the smoking gun for each. Run it from the aeronex-api directory.
#
# Usage:  bash scripts/diagnose-csrf-500.sh
# ─────────────────────────────────────────────────────────────────────────────
set -u

API_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$API_DIR"

echo "── AeroNex API CSRF 500 diagnostic ──────────────────────────────"
echo "Working dir: $API_DIR"
echo

# ── 1. Is the API process even running? ────────────────────────────
echo "[1/7] Checking aeronex-api process on :4103"
if command -v pm2 >/dev/null 2>&1; then
  pm2 status aeronex-api 2>&1 | tail -15
  echo
  echo "    Last 40 lines of error log:"
  pm2 logs aeronex-api --lines 40 --nostream --err 2>&1 | tail -40
else
  echo "    pm2 not in PATH — checking for next-server process directly"
  pgrep -fa "next.*4103\|aeronex-api" || echo "    no aeronex-api process found"
fi
echo

# ── 2. Is something listening on 4103? ─────────────────────────────
echo "[2/7] Port 4103 listener"
if command -v ss >/dev/null 2>&1; then
  ss -ltnp 2>&1 | grep ":4103 " || echo "    nothing listening on :4103"
elif command -v lsof >/dev/null 2>&1; then
  lsof -iTCP:4103 -sTCP:LISTEN 2>&1 | tail -5 || echo "    nothing listening on :4103"
else
  echo "    no ss/lsof available; skip"
fi
echo

# ── 3. Direct CSRF probe ─────────────────────────────────────────────
echo "[3/7] Direct hit to /api/auth/csrf (HTTP code + first 300 bytes)"
if command -v curl >/dev/null 2>&1; then
  code=$(curl -s -o /tmp/csrf-body -w '%{http_code}' http://127.0.0.1:4103/api/auth/csrf || echo "curl-failed")
  echo "    HTTP $code"
  head -c 300 /tmp/csrf-body 2>/dev/null
  echo
  if [ "$code" = "500" ]; then
    echo "    → API is up but the route is 500-ing. See [1] error log."
  elif [ "$code" = "200" ]; then
    echo "    → CSRF route is HEALTHY directly. If portals still 500, the proxy"
    echo "      rewrite is misrouting OR the portal next.config rewrites point to"
    echo "      a stale host."
  fi
fi
echo

# ── 4. Env sanity ──────────────────────────────────────────────────
echo "[4/7] Critical env vars"
for v in NODE_ENV NEXTAUTH_URL AUTH_SECRET AERONEX_CREDENTIAL_KEY DATABASE_URL; do
  if [ -n "${!v:-}" ]; then
    if [ "$v" = "AUTH_SECRET" ] || [ "$v" = "AERONEX_CREDENTIAL_KEY" ] || [ "$v" = "DATABASE_URL" ]; then
      echo "    $v: <set, ${#v} chars>"
    else
      echo "    $v: ${!v}"
    fi
  else
    echo "    $v: <NOT SET>  ← may cause module-load throw"
  fi
done
sec="${AUTH_SECRET:-}"
if [ -n "$sec" ] && [ "${#sec}" -lt 32 ]; then
  echo "    !! AUTH_SECRET is shorter than 32 chars — auth.ts THROWS at module load"
  echo "       in production. Fix: openssl rand -hex 32 → put in .env, restart."
fi
echo

# ── 5. Migration state ─────────────────────────────────────────────
echo "[5/7] Prisma migration state"
if [ -x node_modules/.bin/prisma ]; then
  node_modules/.bin/prisma migrate status 2>&1 | tail -25
else
  echo "    prisma CLI not in node_modules — run 'npm install' first"
fi
echo

# ── 6. Build freshness ─────────────────────────────────────────────
echo "[6/7] Build freshness"
if [ -d .next ]; then
  echo "    .next dir mtime: $(stat -c '%y' .next 2>/dev/null || stat -f '%Sm' .next)"
  echo "    src newest file: $(find src -type f -newer .next 2>/dev/null | head -5)"
  if find src -type f -newer .next 2>/dev/null | read -r _; then
    echo "    !! Some source files are NEWER than .next — rebuild required:"
    echo "       npm run build && pm2 reload aeronex-api"
  else
    echo "    OK: .next is at least as fresh as src"
  fi
else
  echo "    !! No .next directory — server cannot start in production mode"
fi
echo

# ── 7. Quick auth-route bundle sanity ──────────────────────────────
echo "[7/7] auth route bundle"
ROUTE_JS=".next/server/app/api/auth/[...nextauth]/route.js"
if [ -f "$ROUTE_JS" ]; then
  if node --check "$ROUTE_JS" 2>&1; then
    echo "    OK: parses"
  else
    echo "    !! BUNDLE PARSE ERROR — rebuild required"
  fi
else
  echo "    !! Missing $ROUTE_JS — rebuild required"
fi
echo
echo "── done ─────────────────────────────────────────────────────────"
