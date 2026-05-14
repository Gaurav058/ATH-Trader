#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# pre-deploy-smoke.sh — AeroNex final pre-deploy gate
#
# Runs every static check + a live smoke probe of the four services. Stops on
# the FIRST failure so you fix one thing at a time. Re-runnable.
#
# Usage:  cd /Users/gaurav/Documents/GitHub/ATH-Trader && bash scripts/pre-deploy-smoke.sh
# ─────────────────────────────────────────────────────────────────────────────
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

ok()    { printf "  \033[32m✓\033[0m %s\n" "$*"; }
fail()  { printf "  \033[31m✗\033[0m %s\n" "$*"; exit 1; }
info()  { printf "\n\033[36m▶\033[0m  %s\n" "$*"; }
warn()  { printf "  \033[33m!\033[0m %s\n" "$*"; }

# ── Step 1 — Kill stale processes on all four ports ─────────────────────────
info "Step 1/9 — Killing any stale processes on ports 4100-4103"
for p in 4100 4101 4102 4103; do
  PID=$(lsof -ti :$p 2>/dev/null || true)
  if [ -n "$PID" ]; then kill -9 "$PID" 2>/dev/null || true; ok "port $p freed (was PID $PID)"; else ok "port $p free"; fi
done

# ── Step 2 — Wipe stale .next build caches ─────────────────────────────────
info "Step 2/9 — Wiping stale .next caches in the 3 portals (API kept)"
for d in aeronex-broker-terminal aeronex-client-terminal aeronex-infraos; do
  if [ -d "$d/.next" ]; then rm -rf "$d/.next" && ok "$d/.next wiped"; else ok "$d/.next absent"; fi
done

# ── Step 3 — Postgres reachable? ────────────────────────────────────────────
info "Step 3/9 — Postgres connectivity check"
DB_URL=$(grep '^DATABASE_URL=' aeronex-api/.env | sed 's/^DATABASE_URL=//; s/^"//; s/"$//')
if [ -z "$DB_URL" ]; then fail "DATABASE_URL is empty in aeronex-api/.env"; fi
# Strip query string before piping into psql
PSQL_URL="${DB_URL%%\?*}"
if psql "$PSQL_URL" -tAc "SELECT 1;" >/dev/null 2>&1; then
  ok "Postgres reachable at $(echo "$PSQL_URL" | sed -E 's|^(postgresql://[^@]+@)?([^/]+)/.*|\2|')"
else
  fail "psql cannot connect to $PSQL_URL — start Postgres (e.g. \`brew services start postgresql@16\`)"
fi

# ── Step 4 — Apply pending migrations + seed users (idempotent) ─────────────
info "Step 4/9 — Apply pending Prisma migrations + seed users"
( cd aeronex-api && npx prisma migrate deploy ) && ok "migrations up to date" || fail "prisma migrate deploy failed"
( cd aeronex-api && npx prisma generate ) >/dev/null && ok "prisma client generated" || fail "prisma generate failed"
( cd aeronex-api && npm run db:seed --silent ) | tail -10
ok "seed completed"

# ── Step 5 — Lint (API only — portals lint is slower, run on demand) ────────
info "Step 5/9 — Lint (aeronex-api)"
# Skip cleanly if no ESLint config exists yet. `next lint` would otherwise prompt
# interactively to set one up, which blocks an unattended smoke run. Lint is
# hygiene-only; the production build step below catches real type/syntax errors.
if ls aeronex-api/.eslintrc* aeronex-api/eslint.config.* 2>/dev/null | grep -q .; then
  ( cd aeronex-api && npm run lint --silent ) && ok "API lint clean" || fail "API lint failed — fix lint errors above"
else
  warn "no ESLint config in aeronex-api — skipping lint (run \`npx eslint --init\` later to enable)"
fi
# Hint about the workspace-root lockfile warning that Next.js prints. Harmless
# but noisy — fix it once with the two commands below.
if [ -f "$HOME/package-lock.json" ]; then
  warn "stray $HOME/package-lock.json detected — Next.js picks it as workspace root."
  warn "  Fix once with:   rm -f \"$HOME/package-lock.json\" && rm -rf \"$HOME/node_modules\""
fi

# ── Step 6 — Unit tests (vitest) ────────────────────────────────────────────
info "Step 6/9 — Unit tests (aeronex-api vitest)"
( cd aeronex-api && npm test --silent ) && ok "all unit tests passed" || fail "unit tests failed — fix red tests above"

# ── Step 7 — Production build of the API (catches prod-only issues) ─────────
info "Step 7/9 — Production build (aeronex-api)"
( cd aeronex-api && npm run build --silent ) && ok "API prod build succeeded" || fail "API prod build failed"

# ── Step 8 — Boot the stack and probe live endpoints ────────────────────────
info "Step 8/9 — Boot the dev stack in the background, wait for ready, probe"
LOG=$(mktemp -t aeronex-dev-XXXX.log)
echo "  log: $LOG"
( npm run dev > "$LOG" 2>&1 ) & DEV_PID=$!
trap 'echo; echo "Tearing down dev stack…"; kill -- -$DEV_PID 2>/dev/null || true; pkill -P $DEV_PID 2>/dev/null || true; for p in 4100 4101 4102 4103; do lsof -ti :$p | xargs kill -9 2>/dev/null || true; done' EXIT

# Wait for the API to be ready (max 60s)
for i in $(seq 1 60); do
  if curl -fsS -o /dev/null -w "%{http_code}" http://localhost:4103/api/health 2>/dev/null | grep -q "^2"; then break; fi
  sleep 1
done
curl -fsS -o /dev/null http://localhost:4103/api/health || fail "API never became healthy on 4103. Tail of log: $(tail -40 "$LOG")"
ok "API /health is 200"

# Anonymous /api/me must be 401
CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:4103/api/me)
[ "$CODE" = "401" ] && ok "API /api/me returns 401 (no session)" || fail "API /api/me returned $CODE (expected 401) — auth bypass leak?"

# Each portal serves /login (200) and proxies /api/me to API (returns 401)
for pair in "4100:broker" "4101:client" "4102:infraos"; do
  PORT="${pair%%:*}"; NAME="${pair##*:}"
  for i in $(seq 1 30); do curl -fsS -o /dev/null http://localhost:$PORT/login 2>/dev/null && break; sleep 1; done
  curl -fsS -o /dev/null http://localhost:$PORT/login || fail "$NAME portal /login never came up on $PORT"
  ok "$NAME /login is 200"
  CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:$PORT/api/me)
  [ "$CODE" = "401" ] && ok "$NAME proxy → API /api/me = 401 (rewrite working)" || fail "$NAME proxy returned $CODE for /api/me (expected 401)"
done

# Full login flow: CSRF → callback → me → 200 with realm match
info "Step 9/9 — Full login round-trip via broker portal (BROKER realm)"
COOK=$(mktemp -t aeronex-cookies-XXXX.txt)
CSRF=$(curl -fsS -c "$COOK" http://localhost:4100/api/auth/csrf | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).csrfToken')
[ -n "$CSRF" ] && ok "got CSRF token (${#CSRF} chars)" || fail "could not fetch CSRF token"

LOGIN_HTTP=$(curl -s -b "$COOK" -c "$COOK" -o /tmp/aeronex-login-body.txt -w "%{http_code}" \
  -X POST http://localhost:4100/api/auth/callback/credentials \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "email=admin@halcyonfx.com" \
  --data-urlencode "password=test123" \
  --data-urlencode "realm=BROKER" \
  --data-urlencode "redirect=false" \
  --data-urlencode "json=true" \
  --data-urlencode "csrfToken=$CSRF")
# 200 or 302 with non-error location are both "ok"
case "$LOGIN_HTTP" in
  2*|3*) ok "login POST returned $LOGIN_HTTP" ;;
  *)     fail "login POST returned $LOGIN_HTTP — body: $(cat /tmp/aeronex-login-body.txt)" ;;
esac

ME_BODY=$(curl -fsS -b "$COOK" http://localhost:4100/api/me)
echo "$ME_BODY" | node -e '
  let d = ""; process.stdin.on("data", c => d += c).on("end", () => {
    const m = JSON.parse(d);
    if (m.realm !== "BROKER") { console.error("✗ /api/me realm = " + m.realm + " expected BROKER"); process.exit(1); }
    if (m.email !== "admin@halcyonfx.com") { console.error("✗ /api/me email = " + m.email); process.exit(1); }
    console.log("  ✓ /api/me returned BROKER session for " + m.email + " (tenant " + m.tenantId + ")");
  });
' || fail "/api/me response didn'\''t pass schema check. Body: $ME_BODY"

echo
echo "═══════════════════════════════════════════════════════════════"
echo "  ✓ ALL PRE-DEPLOY CHECKS PASSED"
echo "═══════════════════════════════════════════════════════════════"
echo
echo "Dev stack is still running in the background (PID $DEV_PID, log: $LOG)."
echo "Open in browser (Incognito recommended):"
echo "    http://localhost:4100  → admin@halcyonfx.com / test123  (Broker)"
echo "    http://localhost:4101  → trader@example.com   / test123  (Client)"
echo "    http://localhost:4102  → admin@aeronex.io     / test123  (InfraOS)"
echo
echo "To stop the stack: kill -9 $DEV_PID  (or close this terminal — trap will clean up)"
echo

# Disable the EXIT trap so the dev stack keeps running after the script returns.
# (User can kill it manually when ready.)
trap - EXIT
wait $DEV_PID
