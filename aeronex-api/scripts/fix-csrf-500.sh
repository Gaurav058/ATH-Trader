#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# fix-csrf-500.sh — one-shot recovery when /api/auth/csrf returns 500.
#
# Order of operations:
#   1. Stop PM2 aeronex-api (don't touch the portals).
#   2. Wipe Next.js build cache + .next so production "next start" rebuilds
#      from clean ground.
#   3. Regenerate Prisma client from current schema (catches drift after the
#      credentialSecret migration).
#   4. Apply any pending migrations against the live DB.
#   5. Rebuild aeronex-api production bundle.
#   6. Reload PM2 with --update-env so the new worker picks up .env edits.
#   7. Probe /api/auth/csrf locally and report the HTTP code + body.
#
# Run from the monorepo root OR aeronex-api dir — both work.
#
# Usage:
#   bash aeronex-api/scripts/fix-csrf-500.sh
#   # or
#   cd aeronex-api && bash scripts/fix-csrf-500.sh
# ─────────────────────────────────────────────────────────────────────────────
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
API_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ROOT_DIR="$(cd "$API_DIR/.." && pwd)"

cd "$API_DIR"
echo "── fix-csrf-500.sh ──────────────────────────────────────────────"
echo "API dir : $API_DIR"
echo "Root dir: $ROOT_DIR"
echo

# ── 1. Stop PM2 process ─────────────────────────────────────────────
echo "[1/7] Stopping aeronex-api on PM2"
if command -v pm2 >/dev/null 2>&1; then
  pm2 stop aeronex-api 2>&1 | tail -5 || echo "    (was not running)"
else
  echo "    !! pm2 not in PATH — install with: npm i -g pm2"
  echo "    Will continue but you must restart aeronex-api manually after this."
fi
echo

# ── 2. Wipe build artifacts ─────────────────────────────────────────
echo "[2/7] Wiping .next and node_modules/.cache"
rm -rf .next node_modules/.cache
echo "    OK"
echo

# ── 3. Prisma generate ──────────────────────────────────────────────
echo "[3/7] Prisma generate (rebuilds @prisma/client from schema)"
npx prisma generate 2>&1 | tail -8
echo

# ── 4. Prisma migrate deploy ────────────────────────────────────────
echo "[4/7] Prisma migrate deploy (applies pending migrations to live DB)"
npx prisma migrate deploy 2>&1 | tail -15
echo

# ── 5. Next.js production build ─────────────────────────────────────
echo "[5/7] Building production bundle (this is the slow step)"
npm run build 2>&1 | tail -20
echo

# ── 6. Restart PM2 with fresh env ───────────────────────────────────
echo "[6/7] Restarting PM2 aeronex-api with --update-env"
if command -v pm2 >/dev/null 2>&1; then
  # Use the ecosystem file at the repo root so the env block (NODE_ENV,
  # PORT) is re-applied. --update-env forces .env re-read.
  if [ -f "$ROOT_DIR/ecosystem.config.js" ]; then
    cd "$ROOT_DIR"
    pm2 start ecosystem.config.js --only aeronex-api --update-env 2>&1 | tail -10
    cd "$API_DIR"
  else
    pm2 restart aeronex-api --update-env 2>&1 | tail -10
  fi
else
  echo "    !! pm2 missing — start manually:"
  echo "       cd $API_DIR && NODE_ENV=production node node_modules/next/dist/bin/next start -p 4103"
fi
echo

# ── 7. Probe /api/auth/csrf locally ─────────────────────────────────
echo "[7/7] Waiting for aeronex-api to come up on :4103…"
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4103/api/auth/csrf 2>/dev/null | grep -qE '^[0-9]+$'; then
    break
  fi
  sleep 1
done

code=$(curl -s -o /tmp/csrf-body -w '%{http_code}' http://127.0.0.1:4103/api/auth/csrf 2>&1 || echo "curl-failed")
echo "    GET /api/auth/csrf → HTTP $code"
echo "    Body:"
head -c 400 /tmp/csrf-body 2>/dev/null
echo
echo

if [ "$code" = "200" ]; then
  echo "✓ RECOVERED. Login should work across all three portals now."
  echo "  Reload your browser tabs and try logging in."
elif [ "$code" = "500" ]; then
  echo "✗ Still 500 after a clean rebuild. Dumping last 60 lines of error log:"
  if command -v pm2 >/dev/null 2>&1; then
    pm2 logs aeronex-api --err --lines 60 --nostream 2>&1 | tail -60
  fi
  echo
  echo "Paste those 60 lines back so we can fix the actual stack trace."
else
  echo "? Unexpected HTTP $code — check the service:"
  command -v pm2 >/dev/null 2>&1 && pm2 status aeronex-api
fi

echo
echo "── done ─────────────────────────────────────────────────────────"
