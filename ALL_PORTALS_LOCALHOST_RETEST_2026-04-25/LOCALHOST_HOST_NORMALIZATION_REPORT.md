# LOCALHOST_HOST_NORMALIZATION_REPORT
Date: 2026-04-25.

## Target contract
- API auth host: `http://localhost:4103`
- Broker OS:     `http://localhost:4100`
- Client:        `http://localhost:4101`
- InfraOS:       `http://localhost:4102`

## What is actually configured today
| File | `NEXTAUTH_URL` | `API_INTERNAL_URL` / rewrite target | Notes |
|---|---|---|---|
| `aeronex-api/.env` | `http://localhost:4103` | — | `DISABLE_2FA_FOR_LOCAL_TESTING=1` guarded by `isLocalAuthHost` regex |
| `aeronex-broker-terminal/.env` | `http://localhost:4100` | `http://localhost:4103` (next.config.ts rewrite) | — |
| `aeronex-client-terminal/.env` | `http://localhost:4101` | `http://localhost:4103` | — |
| `aeronex-infraos/.env` | `http://localhost:4102` | `http://localhost:4103` | — |

## CORS allow-list in API middleware
```
http://localhost:4100, :4101, :4102, :4111
http://127.0.0.1:4100, :4101, :4102, :4111
```
Both `localhost` and `127.0.0.1` variants are accepted. Verified live:
```
GET  http://localhost:4103/api/auth/csrf  Origin: http://localhost:4100
→ 200  Access-Control-Allow-Origin: http://localhost:4100
       Access-Control-Allow-Credentials: true
```

## `api-client.ts` auth base selection
```ts
function localApiOrigin() {
  if (typeof window === "undefined") return "";
  return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)
    ? "http://localhost:4103" : "";
}
function authApiUrl() { return API_URL || localApiOrigin(); }
```
Consequences of this (important):
- The browser's CSRF + login POSTs go cross-origin **directly to `http://localhost:4103`** regardless of whether the user typed `localhost` or `127.0.0.1` in the address bar.
- That normalizes all auth network traffic to `localhost:4103`.
- The CORS allow-list on the API accepts both origins, so cross-origin works from either.
- `/api/me` and other API calls still go same-origin (through the portal Next.js rewrite).

## Cookie scope under this arrangement
`authjs.session-token` is written by the API response with no `Domain=` attribute. That makes it **host-only for `localhost`**, and per RFC 6265 cookies with no Domain are port-agnostic — so a single `localhost` cookie jar serves all four ports (`:4100`, `:4101`, `:4102`, `:4103`).

If the user types `127.0.0.1` in the address bar, the browser treats that as a **different host** than `localhost`, so the cookie from one will NOT reach the other. This is the only `localhost` vs `127.0.0.1` pitfall in the stack. Recommendation: pick ONE and use it consistently per session. The instructions standardize on `localhost`.

## Applied normalization
No code change was needed to env or hostname handling — the configuration already resolves everything to `localhost` for auth (via `authApiUrl()` localApiOrigin fallback). Users should consistently visit `http://localhost:4100 / 4101 / 4102`.

## Caveat: production safety unchanged
`src/lib/env-guard.ts` FATAL-exits when `DISABLE_2FA_FOR_LOCAL_TESTING=1` is paired with any non-localhost host. Verified still intact:
```
FATAL: Refusing to start with insecure configuration in production.
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
```
