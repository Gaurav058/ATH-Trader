# TWELVE DATA OUTAGE RUNBOOK
Version: 1.0 · Owner: Platform / On-call
Last updated: 2026-04-24

## Scope
What to do when the only permitted market-data provider (Twelve Data) is unreachable, rate-limited, or returning stale / bad data in public production.

In this architecture Twelve is the sole source of truth for quotes and OHLC. There is **no simulated / synthetic fallback in strict production** — that is the deliberate design. This runbook covers:

- Detection
- Customer protection (position freeze / read-only mode)
- Communication
- Recovery
- Post-incident verification

## 1. Detection signals

Automated:
- `/api/quotes`, `/api/ohlc`, `/api/symbols` returning **HTTP 503** with headers
  - `X-Provider-Provenance: degraded`
  - `X-Provider-Reason: credential-missing | non-twelve-provider | no-binding | simulated-fallback-blocked`
- `/api/quotes/stream` emitting an SSE `error` event instead of `quote` events.
- PM2 log line `TwelveDataMarketDataAdapter ... HTTP <n>` recurring.

Manual:
- Client Terminal “Market data degraded — retrying…” banner stays on for > 60 s.
- Trader support reports stale prices.

Escalation trigger: any 503 rate ≥ 5 % over a rolling 1-minute window, OR any burst > 30 s with no successful fetch.

## 2. Immediate customer protection (within 2 minutes)

On-call must open the InfraOS console as `PROVIDER_ADMIN` and perform:

1. **Lock new position opens** per tenant:
   - `PATCH /api/tenants/:id` → set `tradingMode: "CLOSE_ONLY"` (existing route, existing field).
   - This prevents trader from opening new positions against stale/missing prices while allowing close-outs using their last-agreed price.
2. **Post a system-wide banner** via Client Terminal admin broadcast (the existing `/api/broadcasts` endpoint) with text:
   > “Market data provider degradation — trading restricted to CLOSE_ONLY until prices resume. Your open positions are safe.”
3. **Do NOT attempt** to swap the provider binding to `internal-simulated`. The hard lock will reject it; moreover, trading against synthetic prices is a regulatory exposure.

## 3. Triage — why is Twelve down?

Classify by the `X-Provider-Reason` header (or log line) on the 503:

| Reason | Likely cause | First action |
|---|---|---|
| `credential-missing` | Secret rotation error, secret store unmounted, `*_FILE` path wrong | Re-verify secret mount: `cat /run/secrets/twelve_data_api_key` — read-check from inside the API container |
| `non-twelve-provider` | Someone’s binding flipped / a tenant’s default provider is not Twelve | Check `TenantFeedBinding` for the affected tenant; delete the non-Twelve row; re-assert the Twelve row as `isDefault=true` |
| `no-binding` | Binding accidentally deleted | Recreate via `POST /api/tenants/:id/feed-bindings` with the FP-TD1 provider id |
| `simulated-fallback-blocked` | Runtime tried to fall back (real Twelve outage or network partition) | Go to §4 |

## 4. Upstream Twelve Data outage

a. **Confirm vendor status.** Hit Twelve’s status page (https://status.twelvedata.com) and the API directly:
```bash
curl -sSf "https://api.twelvedata.com/quote?symbol=EUR/USD&apikey=${TWELVE_DATA_API_KEY}"
```
If vendor status is red, note the incident ID.

b. **Check rate limiting.** A 429 or repeated 403 means quota breach. Inspect recent request volume in PM2 logs:
```bash
pm2 logs aeronex-api --lines 500 | grep -Ei "twelve|rate|quota|429"
```
If rate-limited, raise the plan level with Twelve (out of band) or reduce the tenant request volume (temporarily throttle at the route layer via `Retry-After: 60`).

c. **Check network egress.** From the host:
```bash
curl -vI https://api.twelvedata.com 2>&1 | head -40
```
If DNS / TLS / TCP fails, coordinate with infra to restore egress; do not flip the provider.

d. **If the outage exceeds 15 minutes and customer comms require it**, consider:
- Extending CLOSE_ONLY mode with a public status notice on the marketing site.
- Do **NOT** enable `NEXT_PUBLIC_ALLOW_MOCK=1` — env-guard will FATAL-exit the API, AND it re-arms synthetic prices in the UI, which is the opposite of what we want.

## 5. Recovery

Once Twelve upstream is healthy and local secret / binding are verified:

1. Hit `/api/quotes?symbols=EURUSD,XAUUSD` as `PROVIDER_ADMIN` and confirm HTTP 200 with sane bid/ask values.
2. Confirm `X-Provider-Key: twelve-data` on the successful response (or absence of `X-Provider-Provenance: degraded`).
3. In InfraOS, per tenant: `PATCH /api/tenants/:id` → `tradingMode: "NORMAL"`.
4. Post recovery notice via broadcast.
5. Trigger the existing audit trail entry template: `OPERATIONAL.PROVIDER.RECOVERY`.

## 6. Post-incident verification (within 1 hour)

- `scripts/audit-auth-probe.mjs` returns green (login / quotes / trades).
- `scripts/twelve-only-negative-test.ts` still passes (confirms no one silently flipped a flag during the incident).
- `scripts/clean-host-staging-probe.ts` still passes against the staging host.
- PnL reconciliation: confirm no open position was opened with a price from outside Twelve during the window.

## 7. Do-not-do list

- ❌ Do not flip the tenant binding to `internal-simulated` — the hard lock rejects it, and doing so during an outage would also be a regulatory issue.
- ❌ Do not set `NEXT_PUBLIC_ALLOW_MOCK=1` — the API will FATAL-exit and every portal will refuse to boot.
- ❌ Do not re-enable the legacy FP-001..FP-005 providers for PROD; the control-plane guards reject that PATCH.
- ❌ Do not disable `env-guard` — the same guard is what enforces the safety envelope.

## 8. Contact ladder

1. Platform on-call (API + InfraOS)
2. Security on-call (if reason includes anything auth-related)
3. Vendor liaison (Twelve Data account owner)
4. Broker compliance (if outage > 30 min or if any order filled on a stale quote)

---

Appendix A — cheat-sheet commands

```bash
# Confirm only Twelve PROD bindings exist
cd aeronex-api && npx tsx scripts/list-prod-bindings.ts

# Confirm the provider is enabled + running
npx tsx scripts/show-fp-td1.ts

# Hard-lock smoke (simulated non-localhost)
npx tsx scripts/twelve-only-negative-test.ts
```
