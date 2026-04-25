# COOKIE_AND_SESSION_DIAGNOSIS
Date: 2026-04-24.

## NextAuth cookies (observed live from API `localhost:4103`)
| Name | Secure | HttpOnly | SameSite | Path | Domain |
|---|---|---|---|---|---|
| `authjs.csrf-token` | false | true | Lax | `/` | host-only |
| `authjs.callback-url` | false | true | Lax | `/` | host-only |
| `authjs.session-token` | **false** | true | Lax | `/` | **host-only** |
| `csrf-token` (portal middleware) | true | false | lax | `/` | host-only |

The session token is the plain `authjs.session-token` (not the `__Secure-…` prefixed variant) because `NEXTAUTH_URL` is `http://localhost:4103` (http scheme → `useSecureCookies` is false). Browser accepts it on http.

## Host-only, port-agnostic behaviour (RFC 6265)
Cookies without a `Domain=` attribute are **host-only**. "Host" here is the hostname, **not** the hostname+port. Browsers will attach these cookies to any request to the same hostname regardless of port.

Consequence for this setup:
```
Portal             Browser origin            Cookie scope it shares
Client Terminal    http://localhost:4101      localhost   (:4101, :4100, :4102, :4103)
Broker OS          http://localhost:4100      localhost   (same pool)
InfraOS            http://localhost:4102      localhost   (same pool)
API                http://localhost:4103      localhost   (same pool)
```
All four services running on `localhost` share one cookie pool. Whichever portal was touched last "wins" the `authjs.session-token` value; all other portals see that session when they call `/api/me`.

## Proven cross-port leakage (live test)
```
# 1) CLIENT login on :4101  → Set-Cookie: authjs.session-token=... (host=localhost)
# 2) GET /api/me on :4100   → returns CLIENT user (realm=CLIENT, role=TRADER)
```
No CSRF error, no 401, no redirect — the session cookie is happily reused across ports.

## Secondary observation
`NEXTAUTH_URL` on each portal is set to that portal's own URL (`localhost:4100/4101/4102`), but the portals do not own an auth handler — `/api/auth/*` is rewritten to the API. The API's `NEXTAUTH_URL` is `http://localhost:4103`, so NextAuth-generated redirects (e.g. after successful login) point to `http://localhost:4103/`, not to the portal. This is cosmetic only: the login call uses `redirect:"manual"` in the portal's `api-client.ts` and does not follow the redirect; it calls `refresh()` → `/api/me` on the portal origin. So this is NOT the failure.

## Safe vs. dangerous cookie attributes
None of the cookie attributes themselves are insecure for local dev. The issue is architectural: three portal origins sharing a hostname + one session cookie name. On real production (distinct domains per portal) this cannot happen.
