# IQFeed Bridge Contract

This document defines the REST contract between **the IQFeed bridge** (a service
you run on a Windows host alongside `IQConnect.exe`) and **aeronex-api** (the
ATH-Trader API that consumes it through `IqFeedMarketDataAdapter`).

It is the *only* document the bridge developer needs to satisfy. If the bridge
implements every endpoint below exactly as specified, the adapter will work
without modification.

---

## Why a bridge exists

IQFeed is not a cloud API. DTN ships `IQConnect.exe`, which runs on a Windows
machine, authenticates with your IQFeed trial credentials, and exposes data
**only on localhost TCP ports** using a proprietary newline-delimited frame
format:

| Port | Purpose |
|---|---|
| 5009 | Admin |
| 5010 | Lookup (history, fundamentals, symbol search) |
| 9100 | Level 1 quote streaming |
| 9200 | Derivative / interval bar streaming |

aeronex-api is serverless (Vercel). It cannot dial into a localhost socket on
your Windows host. The bridge process closes that gap: it opens the IQConnect
sockets, normalizes the frames into JSON, and exposes the endpoints below over
HTTPS on a publicly reachable URL (typically a TLS-terminating reverse proxy
like Cloudflare Tunnel or Caddy in front of the bridge process).

```
┌──────────────────────┐    TCP (localhost)    ┌──────────────────────┐
│  IQConnect.exe       │ ←──────────────────── │  IQFeed Bridge        │
│  (DTN, Windows)      │                       │  (this contract)      │
│  5009 / 5010 / 9100  │                       │  HTTPS REST           │
└──────────────────────┘                       └──────────┬───────────┘
                                                          │
                                              HTTPS + Bearer auth
                                                          │
                                                          ▼
                                              ┌──────────────────────┐
                                              │  aeronex-api         │
                                              │  IqFeedAdapter       │
                                              └──────────────────────┘
```

---

## Trial scope: FX only

The trial entitlement is forex only. The bridge **must** refuse non-FX requests
even if the adapter ever sends one (it shouldn't — the adapter enforces this
too — but defense in depth matters). Specifically:

- If the requested symbol is not in the allow-list `{ EURUSD, GBPUSD, USDJPY,
  AUDUSD, USDCAD, USDCHF, NZDUSD, XAUUSD, XAGUSD, EURGBP, EURJPY, GBPJPY }`
  (or a configurable superset that stays FX-only), return `422 Unprocessable
  Entity` with `error = "symbol_out_of_trial_scope"`.
- The bridge does not need to enforce currency-pair business logic, only the
  scope gate.

XAUUSD / XAGUSD are included as spot metals that DTN typically ships with FX
trials, but verify against your specific entitlement before enabling them.

---

## Authentication

All requests carry a Bearer token:

```
Authorization: Bearer <IQFEED_BRIDGE_TOKEN>
```

- The bridge generates this token at startup and writes it to its config file.
- aeronex-api reads the matching token from `process.env.IQFEED_BRIDGE_TOKEN`
  (or from the encrypted `FeedProvider.credentialSecret` set via InfraOS).
- A missing, malformed, or wrong token returns `401 Unauthorized` with body
  `{ "error": "unauthorized" }`. The bridge MUST NOT leak whether the token
  was missing vs. wrong.
- No other auth scheme is permitted on the bridge surface. No cookie auth,
  no basic auth, no IP allow-lists *as a substitute* for the token (IP
  restriction is fine as an extra layer).

---

## Endpoints

The bridge MUST expose exactly four endpoints. All responses are JSON.

### `GET /quote`

Single-symbol latest tick (bid / ask / last).

**Query:**

| Param | Type | Required | Description |
|---|---|---|---|
| `symbol` | string | yes | Canonical symbol, e.g. `EURUSD` |

**200 response:**

```json
{
  "symbol": "EURUSD",
  "bid": 1.08742,
  "ask": 1.08745,
  "last": 1.08744,
  "dailyHigh": 1.0912,
  "dailyLow": 1.0840,
  "changePct": 0.15,
  "volume24h": null,
  "tsUtc": "2026-05-26T09:14:22.184Z",
  "source": "iqfeed",
  "freshness": "fresh"
}
```

| Field | Type | Notes |
|---|---|---|
| `symbol` | string | echo of input, uppercased |
| `bid` | number | required |
| `ask` | number | required |
| `last` | number\|null | nullable if IQFeed hasn't sent a last yet |
| `dailyHigh` | number\|null | from L1Update message |
| `dailyLow` | number\|null | from L1Update message |
| `changePct` | number\|null | percent change since session open, signed |
| `volume24h` | number\|null | typically null for FX |
| `tsUtc` | string (ISO 8601) | wall-clock UTC when the bridge produced this row |
| `source` | literal `"iqfeed"` | constant |
| `freshness` | `"fresh"` \| `"stale"` | bridge-side staleness flag |

**Errors:**

| Status | `error` | Meaning |
|---|---|---|
| 400 | `bad_request` | Missing or malformed `symbol` |
| 401 | `unauthorized` | Bad / missing token |
| 422 | `symbol_out_of_trial_scope` | Symbol not in FX allow-list |
| 503 | `iqconnect_disconnected` | `IQConnect.exe` socket closed; reconnect in progress |
| 504 | `iqconnect_timeout` | No tick observed within the staleness window |

### `GET /ohlc`

Historical bars for charts.

**Query:**

| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `symbol` | string | yes | — | Canonical symbol |
| `interval` | string | yes | — | One of `1m`, `5m`, `15m`, `1h`, `4h`, `1d` |
| `limit` | integer | no | 200 | Max bars, capped at 1000 |

**200 response:**

```json
{
  "symbol": "EURUSD",
  "interval": "1m",
  "bars": [
    {
      "tsUtc": "2026-05-26T09:13:00.000Z",
      "open": 1.08741,
      "high": 1.08749,
      "low": 1.08738,
      "close": 1.08745,
      "volume": null
    }
  ],
  "source": "iqfeed"
}
```

Bars are ordered chronologically (oldest first). `volume` is typically null
for FX. The bridge SHOULD use IQFeed's `HIT` / `HID` lookup commands on port
5010 for history, not the streaming derivative port.

**Errors:** same set as `/quote`, plus `400 invalid_interval` for an interval
not in the allow-list above.

### `GET /symbols`

Symbol lookup / search.

**Query:**

| Param | Type | Required | Default | Description |
|---|---|---|---|---|
| `q` | string | no | `""` | Substring to match (case-insensitive) |
| `limit` | integer | no | 50 | Max results, capped at 200 |

**200 response:**

```json
{
  "symbols": [
    {
      "symbol": "EURUSD",
      "description": "Euro vs US Dollar",
      "group": "FX",
      "digits": 5,
      "pipSize": 0.0001,
      "tradable": true
    }
  ],
  "scope": "FX_ONLY",
  "source": "iqfeed"
}
```

The `scope` field tells aeronex-api / InfraOS that the universe returned is
restricted by the trial entitlement. The bridge MUST set this to `"FX_ONLY"`
while the trial is active.

### `GET /health`

Liveness + IQConnect state. Cheap (must respond in < 200 ms).

**200 response:**

```json
{
  "ok": true,
  "iqconnectConnected": true,
  "lastTickAtUtc": "2026-05-26T09:14:22.184Z",
  "uptimeSeconds": 32184,
  "queuedRequests": 0,
  "version": "1.0.0",
  "scope": "FX_ONLY"
}
```

Health is **never** 500 unless the bridge process itself is broken. If
`IQConnect.exe` is down, return `200` with `ok: false` and
`iqconnectConnected: false` — the adapter handles the "feed degraded" case
explicitly and would otherwise mis-classify a bridge-up-but-feed-down state.

The aeronex-api adapter maps the health response to ATH's `ServiceState` enum:

| Bridge response | ServiceState |
|---|---|
| `ok: true, iqconnectConnected: true` | `RUNNING` |
| `ok: true, iqconnectConnected: false` | `DEGRADED` |
| `ok: false` | `DOWN` |
| timeout / unreachable | `DOWN` (set by adapter, not bridge) |

---

## Timeouts and retries

- The adapter sets a 4-second request timeout. The bridge SHOULD respond to
  `/quote` and `/health` in well under 1 second steady state.
- The adapter does NOT retry on its own — a failed `/quote` becomes a typed
  503 from aeronex-api. Retry logic, if any, lives in the bridge.
- The bridge SHOULD use connection pooling against IQConnect, not open a
  fresh socket per request. IQConnect.exe rate-limits new connections.

---

## Symbol mapping

IQFeed uses standard 6-letter FX symbols (`EURUSD`, `GBPUSD`, …). Spot metals
are `XAUUSD` / `XAGUSD`. The bridge should accept either uppercase or mixed
case in the request and echo back uppercase. No suffixing (`.FX`, `.SPOT`,
etc.) — aeronex-api uses bare canonical symbols and the FP-IQF-01 seed sets
no symbol prefix.

---

## Deployment notes (Windows host)

1. Install `IQConnect.exe` from your DTN trial download. Log in with the trial
   credentials so it opens the sockets on 5009/5010/9100/9200.
2. Deploy your bridge process (Python with `pyiqfeed`, Node with raw sockets,
   or any language that can speak TCP) on the same host. It MUST be on the
   same host because IQConnect only listens on `127.0.0.1`.
3. Put a TLS-terminating reverse proxy in front of the bridge. Cloudflare
   Tunnel is the easiest path — it gives you a public HTTPS URL with no inbound
   firewall holes. Caddy or nginx on a public VPS works too but requires
   exposing the Windows host.
4. Configure the bridge to listen on its own private port behind the proxy,
   never on `0.0.0.0:80` directly.
5. Generate the Bearer token, write it to the bridge config, and copy the same
   value into Vercel's `IQFEED_BRIDGE_TOKEN` env var.

---

## Wire-up checklist on the aeronex-api side

When the bridge is reachable, complete these steps in InfraOS:

1. Set `iqfeed_prod_eligible = "true"` in `SystemConfig` (only required if
   `aeronex-api` is running with strict production posture — `NODE_ENV=production`
   AND non-localhost `NEXTAUTH_URL`).
2. `prisma db seed` to insert the `FP-IQF-01` row (this step will be added in
   the same commit as the adapter).
3. InfraOS → **Feed Bridge** → open `FP-IQF-01` → set `Enabled = true`,
   `Mode = PRIMARY` (or `BACKUP` if you have another feed as the primary).
   Paste the Bearer token into the **Credential — Secret** field (it's AES-256-GCM
   encrypted before persistence).
4. Bind FP-IQF-01 to the tenants you want in the testing window via the tenant
   feed-binding panel. Quotes will then flow through `/api/quotes` to those
   tenants' BrokerOS and Client Terminal screens.
5. Confirm `GET /api/health/feed-bridge` returns `RUNNING` for the new provider.

---

## What the bridge MUST NOT do

For symmetry with the MT5 connector's posture, and to keep the security
boundary clean:

- No order endpoints. The bridge is read-only with respect to trading state.
- No tenant awareness. The bridge has no concept of who is asking — it serves
  data the same way to every caller that presents a valid token. Tenant scoping
  is enforced inside aeronex-api via `TenantFeedBinding`.
- No persistence of caller identity beyond access logs. The token authenticates
  a service, not a person.
- No mutation of IQConnect state from a public endpoint. Restart / reconnect
  controls, if added, MUST require a separate admin token, not the read token.

---

## Versioning

This contract is `v1.0`. Breaking changes (renaming a field, dropping an
endpoint, changing an error code) bump the major version. Additive changes
(new optional response fields, new endpoints) do not. The bridge MAY expose
its semantic version in `/health.version` but the contract version is what
matters for adapter compatibility.
