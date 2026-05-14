# Runbook 06 — Login failing for many users

**Severity:** SEV1 (auth fully down = trading inaccessible).
**Owner:** Founder + on-call infra.

## Symptom
- Multiple users (across multiple tenants) report cannot log in.
- `/api/auth/callback/credentials` returns 401 / 403 / 500 at elevated rate.
- Sentry shows `bcrypt` / `argon2` / `JWT` / NextAuth errors clustering.
- Step-up TOTP failing immediately after correct password entry.

## Detect

1. Hit health:
   ```bash
   curl -s https://api.aeronex.com/api/health | jq
   ```
   Confirm `ok=true` and the service is reachable.
2. Diff with login-events table:
   ```sql
   SELECT at, email, "tenantId", outcome, reason
   FROM "LoginEvent"
   WHERE at > NOW() - INTERVAL '15 minutes'
   ORDER BY at DESC LIMIT 100;
   ```
   Group by `outcome` / `reason` — find the dominant failure mode.
3. Check rate-limit store:
   ```bash
   # Direct Upstash REST query
   curl -s -H "Authorization: Bearer $UPSTASH_REDIS_REST_TOKEN" \
     "$UPSTASH_REDIS_REST_URL/get/mw:b:login:$IP"
   ```
   If a popular NAT'd office is bucket-empty, that's the cause for a
   slice — but should not be a platform outage.

## Mitigate

### Case A — env var rotation broke verification
- Most common cause: `AUTH_SECRET` was rotated but only one of
  api/broker/client/infraos got the new value, so JWTs minted on one
  service fail validation on another.
- Confirm by checking Vercel + Railway env var hashes (`vercel env pull`,
  `railway variables`).
- Fix: re-apply the same `AUTH_SECRET` everywhere, redeploy all four
  services in lockstep. Existing sessions will be invalidated; users
  must re-login (expected).

### Case B — bcrypt → argon2 rehash blew up on a known hash format
- `lib/password-hash.ts` accepts legacy bcrypt and rehashes on
  successful login. If a hash row is corrupt (truncated by an old
  driver bug), every login attempt for that user 500s.
- Identify the user from Sentry; null out their `passwordHash` and
  trigger a password reset flow:
  ```sql
  UPDATE "User" SET "passwordHash" = '' WHERE email = $email;
  ```
  Then have the user request a password reset.

### Case C — TOTP clock skew
- Step-up `/api/auth/stepup` validates TOTP within a ±1 step window.
- If our Railway instance clock drifts > 30 s, every TOTP fails.
- Railway containers should NTP-sync automatically; if not, redeploy
  the service (forces fresh container).

### Case D — rate limiter store unreachable
- If Upstash is down and middleware can't reach it, every request
  takes the legacy memory-fallback path (per `USE_UPSTASH` boolean
  in `aeronex-api/src/middleware.ts`). This is degraded but functional.
- However, if Upstash returns 5xx slowly (timeouts), middleware
  awaits the fetch before responding — adding 100s of ms to every login.
  Fix by adding a 250 ms timeout around the `limiter.limit()` calls,
  or temporarily set `UPSTASH_REDIS_REST_URL=""` on the API service
  to force the legacy path. **This is a temporary mitigation**, not
  a permanent fix.

## Rollback

- A bad auth deploy can be reverted via Railway → service → deploys → roll back.
- If `AUTH_SECRET` was rotated, you cannot roll back the secret without
  invalidating ALL fresh sessions — accept the re-login cost.

## Postmortem

- Wake the founder for SEV1. Status page within 5 minutes.
- Action items must include:
  1. Synthetic login probe every 60 s from a separate region (Better Stack
     / Pingdom uptime monitor) — alerts to PagerDuty within 2 min.
  2. Pre-deploy gate that diffs `AUTH_SECRET` hash between Railway and
     each Vercel project before allowing a release to proceed.
