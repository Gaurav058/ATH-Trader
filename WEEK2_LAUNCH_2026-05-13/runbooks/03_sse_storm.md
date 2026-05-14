# Runbook 03 — SSE / quote stream connection storm

**Severity:** SEV2 (price feed degraded or absent; trading still possible
via REST but UX is broken).
**Owner:** On-call infra.

## Symptom
- Client / Broker terminals show "Reconnecting…" overlay on MarketWatch.
- Logs show >> normal SSE reconnect rate (`/api/quotes/stream` connects/min).
- API CPU saturates; Railway service shows >80% sustained.
- Upstash hit rate spikes on `mw:global:*` keys.

## Detect

1. Check the live count of open SSE subscriptions:
   ```bash
   curl -s https://api.aeronex.com/api/health/sse-debug \
     -H "Authorization: Bearer $INFRAOS_TOKEN" | jq
   # (returns { activeConnections, perTenant, oldestAgeMs })
   ```
2. Check Sentry for `EventSource` / `stream` errors in the last 15 minutes.
3. Check Twelve Data status page (`status.twelvedata.com`) — if THEIR feed
   is down, every client reconnects, amplifying.
4. Check Railway autoscaling — is it adding instances or pegged at max?

## Mitigate

### Immediate triage
1. **Confirm the upstream is healthy.** If Twelve Data is down, this is a
   vendor incident. Skip to **vendor outage** below.
2. **Confirm rate limiter isn't blocking legitimate reconnects.** Look for
   `429` responses to `/api/quotes/stream`. The `global` rule is 200/min/IP;
   if NAT'd offices are hitting that, raise temporarily in middleware via
   env override:
   ```bash
   railway variables set MIDDLEWARE_GLOBAL_RPM=600
   railway redeploy
   ```
   (Add this var support in `aeronex-api/src/middleware.ts` if it doesn't
   already exist; for now, hard-edit the rule and redeploy.)
3. **Scale out** Railway service `aeronex-api` to 4 instances minimum.
4. **Brownout** the 3-second MarketWatch polling on the client terminal by
   bumping the polling interval via the broker portal `SystemConfig`
   (key `MARKETWATCH_POLL_MS`). Frontend reads this on next render.

### Vendor outage (Twelve Data down)
1. Post status page banner: "Market data delayed — upstream vendor incident".
2. The `lib/market-data/providers/twelve-data.ts` provider returns the last
   known good quote on read failure; if it's older than threshold, surface
   `Health: DELAYED` flag on each symbol. Do NOT switch to internal-simulated
   in production — that violates the Twelve-only law and is gated by
   `isProdStrict()`.
3. Comms cadence: status update every 15 min until resolved.

## Rollback

- Reverting the autoscale to 1 instance must wait until reconnect rate
  has dropped to baseline for >= 15 min, otherwise you'll re-trigger.
- Brownout config changes: revert `MARKETWATCH_POLL_MS` once the storm
  clears. The frontend will pick up the new value on next page load.

## Postmortem

- Was the storm self-inflicted (a deploy that invalidated all sessions)?
  If so, the auth flow needs `Set-Cookie SameSite=Lax` review.
- Was it vendor-induced? Negotiate SLA credit with Twelve Data.
- Action items must include: a Sentry alert on `>3 stddev` SSE reconnect
  rate, and a runbook for staged rollouts that re-issues sessions in waves.
