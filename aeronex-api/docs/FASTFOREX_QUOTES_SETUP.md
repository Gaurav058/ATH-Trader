# Wiring FastForex as the Client Terminal Quote Feed

## What this enables
Once configured, `GET /api/quotes`, `GET /api/ohlc`, `GET /api/symbols`, and the SSE `/api/quotes/stream` endpoint served to the client terminal (port 4101) will return live FX rates from `api.fastforex.io` instead of returning 503 `no-binding`.

## What's already in place (code, this commit)
- `src/lib/market-data/providers/fastforex.ts` — new `MarketDataProviderAdapter` implementation. Calls `/fetch-multi`, `/time-series`, `/currencies`, `/fetch-one`.
- `src/lib/market-data/runtime.ts` — adapter registered under provider key `fastforex`.
- `src/lib/runtime-mode.ts` — provider key `fastforex` is permitted in strict production **only when** the `fastforex_prod_eligible` SystemConfig flag is `true`.

## What you still need to do (operator, in InfraOS)

### 1. Flip the prod-eligible flag
If `aeronex-api` is running with `NODE_ENV=production` AND a non-localhost `NEXTAUTH_URL`, you must enable the flag before the FP binding is accepted. Either:

```sql
-- via psql / Prisma Studio
INSERT INTO "SystemConfig" (key, value, "updatedAt")
VALUES ('fastforex_prod_eligible', 'true', NOW())
ON CONFLICT (key) DO UPDATE SET value = 'true', "updatedAt" = NOW();
```

Or in InfraOS → System Config → set `fastforex_prod_eligible = true`.

On localhost dev (`NEXTAUTH_URL=http://localhost:...`), this is not required — `isProdStrict()` returns false so the gate is skipped.

### 2. Create the FeedProvider row
InfraOS → **Feed Bridge** → **New Provider**:

| Field | Value |
|---|---|
| Name | `FastForex` |
| Provider Key | `fastforex` |
| Bridge / Mode | `REST` / `PRIMARY` (or `BACKUP`, doesn't matter for a single FP) |
| Enabled | ✅ on |
| Credential — Secret (paste API key) | `your-fastforex-api-key` |
| Credential — Reference | *(leave blank)* |
| Runtime Config (JSON) | *(optional, see below)* |

Save. The credentialSecret column will be AES-256-GCM encrypted via `encryptCredential` before persistence (see `src/app/api/lps/route.ts` / `src/app/api/feed-providers/route.ts` for the encryption call path).

#### Optional runtime config
```json
{
  "defaultSymbols": ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "XAUUSD"],
  "probeSymbol": "EURUSD",
  "derivedSpreadBps": 2,
  "requestTimeoutMs": 8000,
  "staleAfterMs": 5000
}
```
- `defaultSymbols` — what `/api/quotes` returns when the client doesn't pass a `?symbols=` filter.
- `derivedSpreadBps` — synthetic spread applied around the FastForex mid-rate (FastForex doesn't quote bid/ask, only mid). 2 bps is the FX-API industry default.

### 3. Bind the FeedProvider to the tenant
InfraOS → **Tenants** → *(your tenant)* → **Feed Binding** → select the FastForex provider → Save.

If you only have one tenant or the binding policy is global, the first enabled FeedProvider is picked automatically — but bind explicitly for clarity.

### 4. Health-check
Hit the FP's health endpoint to confirm credentials are correct:

```bash
curl -s http://localhost:4103/api/feed-providers/<fp-id>/health | jq .
```

Expected: `status: "healthy"` with a sub-500ms latency.

### 5. Verify quotes
From the client terminal (port 4101), open DevTools → Network → reload. The `/api/quotes` request should now return **200** with a `quotes: [...]` array and the `X-Provider-Key: fastforex` header.

You can also curl directly with a session cookie:

```bash
curl -s http://localhost:4103/api/quotes?symbols=EURUSD,XAUUSD | jq .
```

## Symbol model — important
FastForex uses ISO currency codes split into `from` / `to`. AeroNex uses 6-letter pairs:

| AeroNex | FastForex equivalent |
|---|---|
| `EURUSD` | `from=EUR&to=USD` |
| `GBPJPY` | `from=GBP&to=JPY` |
| `XAUUSD` | `from=XAU&to=USD` (gold, premium tier) |
| `XAGUSD` | `from=XAG&to=USD` (silver, premium tier) |
| `BTCUSD` | not supported by FastForex; will be skipped |

Symbols that don't parse as 6-letter ISO pairs (e.g., `US500`, `NAS100`) are silently skipped — the adapter's `health` envelope reports `"N symbol(s) skipped (not 6-letter ISO pair)"` so you can see them in the InfraOS dashboard.

If you need indices / crypto, leave Twelve Data as the binding for those tenants and use FastForex only for FX-pure tenants.

## OHLC intervals
| AeroNex tf | FastForex upstream interval |
|---|---|
| `1m`, `5m`, `15m` | `minutely` (chart layer aggregates) |
| `1h`, `4h` | `hourly` |
| `1d`, `1w` | `daily` |

5m / 15m / 4h / 1w are aggregated from finer FastForex buckets — fine for charting, not for precise tick-by-tick replay.

## Rollback
If the binding misbehaves:
1. InfraOS → Feed Bridge → disable the FastForex provider, or
2. Set `fastforex_prod_eligible = false` in SystemConfig (in strict-prod) — the runtime resolver will then throw `ProviderNotAllowedInProdError`, the routes will return 503, and the terminals will show the empty "no live feed" state.

No code rollback needed; the adapter is dormant when no FP row points at it.
