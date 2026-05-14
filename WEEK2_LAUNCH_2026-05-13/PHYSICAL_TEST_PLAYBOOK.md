# AeroNex Launch — Physical Test & Verification Playbook

This is the end-of-line check sequence. Run it AFTER:

1. Schema migration applied to Neon.
2. `aeronex-api` deployed to Railway with all required env vars.
3. The three Vercel projects (`aeronex-broker-terminal`,
   `aeronex-client-terminal`, `aeronex-infraos`) deployed with subdomain DNS
   pointing to them.
4. DNS records for the 5 broker subdomains are LIVE
   (`broker1.aeronex.com` … `broker5.aeronex.com`).
5. The launch tenant bootstrap script has been run.

Every command below is **read-mostly** unless explicitly marked
`[MUTATES]`. The few mutating commands are the launch bootstrap + the
order-path probe; both are safe by design.

---

## A. Pre-flight sanity (before any deploy)

```bash
# 1. Confirm no committed .env files
cd ATH-Trader
git ls-files | grep -E '(^|/)\.env(\..+)?$' && echo "FAIL: .env tracked" || echo "OK: no .env in git"

# 2. Confirm Next.js is patched (CVE-2025-29927)
for app in aeronex-api aeronex-broker-terminal aeronex-client-terminal aeronex-infraos; do
  echo -n "$app: "
  node -p "require('./$app/package.json').dependencies.next"
done
# Expect: ^15.1.6 (or higher) for all four.

# 3. Run npm audit on each app (must be clean of high/critical)
for app in aeronex-api aeronex-broker-terminal aeronex-client-terminal aeronex-infraos; do
  (cd "$app" && npm audit --audit-level=high) && echo "✓ $app clean" || echo "✗ $app has high/critical"
done

# 4. Scan for secrets in git history (gitleaks)
gitleaks detect --no-banner --redact --verbose
```

---

## B. Schema verification (post-migration, before app deploy)

```bash
# DB connectivity
DATABASE_URL="$NEON_PROD_URL" psql -c "SELECT version();"

# Migration ledger
cd aeronex-api
DATABASE_URL="$NEON_PROD_URL" DIRECT_URL="$NEON_PROD_DIRECT_URL" \
  npx prisma migrate status

# Confirm governance columns exist (Round 2 deferred fields)
DATABASE_URL="$NEON_PROD_URL" psql -c '
  SELECT table_name, column_name FROM information_schema.columns
  WHERE table_name IN ('"'"'TenantFeedBinding'"'"','"'"'TenantLPBinding'"'"','"'"'LiquidityProvider'"'"')
    AND column_name IN ('"'"'isActive'"'"','"'"'enabled'"'"','"'"'disabledReason'"'"','"'"'lastChangedBy'"'"',
                        '"'"'lastChangedAt'"'"','"'"'lastRetestAt'"'"','"'"'lastRetestStatus'"'"',
                        '"'"'lastRetestDetail'"'"','"'"'lastConnectionTestAt'"'"',
                        '"'"'lastConnectionTestStatus'"'"','"'"'lastConnectionTestDetail'"'"')
  ORDER BY table_name, column_name;
'
# Expect: 7 for TenantFeedBinding, 7 for TenantLPBinding, 4 for LiquidityProvider.
```

---

## C. Tenant bootstrap

```bash
# [MUTATES] but idempotent — dry-run first
cd aeronex-api
DATABASE_URL="$NEON_PROD_URL" \
AERONEX_APEX_DOMAIN=aeronex.com \
TWELVE_FEED_PROVIDER_ID=FP-TWELVE \
LAUNCH_DEFAULT_LP_ID=LP-01 \
npx ts-node scripts/launch-grade-tenants-bootstrap.ts --dry-run

# Inspect output. If clean, run for real:
DATABASE_URL="$NEON_PROD_URL" \
AERONEX_APEX_DOMAIN=aeronex.com \
TWELVE_FEED_PROVIDER_ID=FP-TWELVE \
LAUNCH_DEFAULT_LP_ID=LP-01 \
npx ts-node scripts/launch-grade-tenants-bootstrap.ts | tee bootstrap.log
```

---

## D. Per-service health probes (post-deploy, public reachable)

```bash
APEX=aeronex.com

# API
curl -fsS "https://api.$APEX/api/health" | jq

# Each broker subdomain serves the broker terminal
for n in 1 2 3 4 5; do
  echo "--- broker$n ---"
  curl -fsS "https://broker$n.$APEX/api/health" | jq
done

# InfraOS
curl -fsS "https://infraos.$APEX/api/health" | jq
```

Each must return `ok:true` and a matching `service` field.

---

## E. Subdomain → tenant resolver

```bash
# Each request to the API behind a subdomain proxy should resolve to the
# correct tenant id (informational header — does not gate access).
for n in 1 2 3 4 5; do
  expected="BRK-100$n"
  got=$(curl -fsS -H "Host: broker$n.$APEX" "https://api.$APEX/api/health" \
        -D - -o /dev/null | grep -i x-aeronex-resolved-tenant || true)
  echo "broker$n → expected $expected, got: $got"
done
# NB: header reads back only if the API echoes it on /api/health. If it
# does not, swap the URL for any GET endpoint that returns request headers
# (e.g. /api/me when authed).
```

---

## F. CORS + CSRF

```bash
# Preflight from a known portal origin must succeed
curl -i "https://api.$APEX/api/me" \
  -X OPTIONS \
  -H "Origin: https://broker1.$APEX" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: x-csrf-token,authorization" | head -20

# Preflight from a random origin must NOT echo Access-Control-Allow-Origin
curl -i "https://api.$APEX/api/me" \
  -X OPTIONS \
  -H "Origin: https://evil.example" \
  -H "Access-Control-Request-Method: GET" | head -20
```

---

## G. Rate limit smoke (Upstash path)

```bash
# Hit the global limiter — should 429 well before infinite
for i in $(seq 1 250); do
  curl -s -o /dev/null -w "%{http_code}\n" "https://api.$APEX/api/quotes/EURUSD"
done | sort | uniq -c
# Expect mostly 200/401, with 429 appearing once you exceed the 200/min cap
# (or whatever ALLOWED_ORIGINS-relaxed value you set).
```

---

## H. Latency probes (Round 6 scripts)

```bash
cd aeronex-api

# Feed propagation — measures upstream → DB → SSE for several symbols
API_BASE="https://api.$APEX" \
TENANT_ID=BRK-1001 \
AUTH_TOKEN="$LAUNCH_PROBE_JWT" \
SYMBOLS=EURUSD,XAUUSD,BTCUSD \
ITERATIONS=10 \
npx ts-node scripts/launch-grade-latency-feed.ts | tee feed-latency.jsonl

# Order path — places + closes 0.01 lot on the probe account
API_BASE="https://api.$APEX" \
TENANT_ID=BRK-1001 \
ACCOUNT_ID=ACC-LAUNCH-PROBE-1 \
AUTH_TOKEN="$LAUNCH_PROBE_JWT" \
SYMBOL=EURUSD \
ITERATIONS=5 \
npx ts-node scripts/launch-grade-latency-order.ts | tee order-latency.jsonl
```

**Pass thresholds (launch-day):**
- Feed propagation p90 ≤ 4000 ms, p99 ≤ 8000 ms.
- Order path p90 ≤ 1500 ms, p99 ≤ 3500 ms.

Below threshold means we ship. Above threshold → triage before invite-out.

---

## I. RBAC smoke

```bash
# Authenticated CLIENT user must NOT be able to hit InfraOS endpoints
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $CLIENT_JWT" \
  "https://api.$APEX/api/admin/cleanup"
# Expect: 401 or 403, never 200.

# Cross-tenant attempt — broker A must not read broker B's tenant
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $BROKER1_JWT" \
  -H "X-Tenant-Id: BRK-1002" \
  "https://api.$APEX/api/tenants/BRK-1002"
# Expect: 401/403. The middleware-attached resolved-tenant header is
# informational only — RBAC ignores X-Tenant-Id for BROKER realm.
```

---

## J. Twelve-only PROD law

```bash
# Confirm only twelve-data is bound in PROD across all 5 brokers
DATABASE_URL="$NEON_PROD_URL" psql -c "
  SELECT fb.\"tenantId\", fp.\"providerKey\", fb.\"isActive\", fb.\"isDefault\"
  FROM \"TenantFeedBinding\" fb
  JOIN \"FeedProvider\" fp ON fp.id = fb.\"providerId\"
  WHERE fb.environment = 'PROD'
  ORDER BY fb.\"tenantId\";
"
# Every row should have providerKey='twelve-data'.

# Negative test — attempt to bind a non-twelve provider in PROD should fail
cd aeronex-api && npx ts-node scripts/twelve-only-negative-test.ts
```

---

## K. Step-up & audit

```bash
# Trigger a money operation that requires step-up — confirm 401 without TOTP
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $BROKER1_JWT" \
  -H "X-CSRF-Token: $CSRF" \
  -X POST "https://api.$APEX/api/money/deposits/some-id/approve" \
  -d "{}"
# Expect: 401 (X-StepUp-Token required) or 403.

# With a valid TOTP step-up header, action proceeds AND writes AuditEntry.
# Verify by tailing audit:
DATABASE_URL="$NEON_PROD_URL" psql -c "
  SELECT at, action, severity FROM \"AuditEntry\"
  ORDER BY at DESC LIMIT 10;
"
```

---

## L. Canary deploy verification

```bash
# Day-1: only let team-internal traffic + 1 broker in. Verify error budget.
# After 24h with zero SEV1/2, lift restriction to all 5 brokers.

# Sentry release marker (replaces the "Unknown" release in error grouping):
sentry-cli releases new aeronex@$(git rev-parse --short HEAD)
sentry-cli releases set-commits aeronex@$(git rev-parse --short HEAD) --auto
sentry-cli releases finalize aeronex@$(git rev-parse --short HEAD)
sentry-cli releases deploys aeronex@$(git rev-parse --short HEAD) new -e production
```

---

## M. Done criteria

The launch is **physically ready to take real traffic** when:

- [ ] A, B, D, E, F all pass.
- [ ] C succeeds and the bootstrap log shows 5 tenants, 5 feed bindings,
      5 LP bindings, no errors.
- [ ] G shows 429 appearing under sustained spam (limiter is live).
- [ ] H meets thresholds for both probes on at least 3 of 5 brokers.
- [ ] I and J both block illegitimate attempts.
- [ ] K shows step-up enforced and audit entry written.
- [ ] L shows the Sentry release exists.

If any item fails, do NOT invite real traders. Triage, fix, re-run.

---

## N. Rollback signal

Roll back the API to the previous Railway deploy if:

- More than 5% of `/api/health` probes fail in any 10-min window.
- Sentry error rate > 5× baseline sustained 10 min.
- Any margin-misfire alert fires twice within an hour.
- Any auth-related SEV1 alert fires.

Frontend rollback (Vercel) is independent and safe to do per app —
re-promote a prior production deployment from the Vercel dashboard.
