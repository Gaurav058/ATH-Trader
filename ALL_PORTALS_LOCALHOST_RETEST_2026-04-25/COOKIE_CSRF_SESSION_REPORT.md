# COOKIE_CSRF_SESSION_REPORT
Date: 2026-04-25.

## Cookies emitted by the API (live capture)
```
authjs.csrf-token=<hash>%7C<hmac>; Path=/; HttpOnly; SameSite=Lax
authjs.callback-url=http%3A%2F%2Flocalhost%3A4103; Path=/; HttpOnly; SameSite=Lax
authjs.session-token=<JWE>; Path=/; Expires=<+24h>; HttpOnly; SameSite=Lax
```
Attributes:
- `Secure`: **absent** (correct: `NEXTAUTH_URL` is `http://…`, so NextAuth's `useSecureCookies` is false; browsers accept over http://localhost).
- `HttpOnly`: present on all three NextAuth cookies.
- `SameSite=Lax`: present on all three.
- `Domain=`: absent → host-only.

Portal middleware additionally issues a CSRF double-submit cookie used for `/api/*` state-changing requests:
```
csrf-token=<uuid>-<uuid>; Path=/; SameSite=lax; Secure=false; HttpOnly=false
```

## Cross-origin login (browser-simulated)
```
Request : POST http://localhost:4103/api/auth/callback/credentials
Origin  : http://localhost:4100
Cookie  : authjs.csrf-token=…; authjs.callback-url=…
Response: 302 Location: http://localhost:4103/
          Access-Control-Allow-Origin: http://localhost:4100
          Access-Control-Allow-Credentials: true
          Set-Cookie: authjs.session-token=<JWE>; Path=/; HttpOnly; SameSite=Lax
```
Modern browsers accept this Set-Cookie (SameSite=Lax on cross-origin XHR with credentials is permitted for storing; Lax restricts when the cookie is *sent*, not stored).

## Same-origin session read
`/api/me` is not called cross-origin — the portal rewrites `/api/:path*` to `http://localhost:4103` server-side. The browser sends all `localhost` host-only cookies (including `authjs.session-token`) to the portal's own port, the rewrite forwards them, and the API validates the JWE session:
```
GET http://localhost:4100/api/me  (browser → portal Next.js rewrite → API)
→ 200 {"realm":"BROKER","role":"BROKER_ADMIN","tenantId":"BRK-1001",...}
```

## Critical RFC 6265 note — port-agnostic cookies
Since no `Domain=` is set, `authjs.session-token` is scoped to the hostname `localhost`, not to a port. That means:
- Whichever portal wrote the session last, **all** portals on `localhost` see it.
- Typing a different realm's credentials into a different portal will overwrite the cookie (new session wins).
- Typing `127.0.0.1` instead of `localhost` gives a separate cookie jar entirely.

This is handled at the RealmGuard layer (see `MIDDLEWARE_AND_REALM_DECISION_REPORT` from the prior pass) via auto-signOut on `status === "wrong-realm"`. That patch is still in place.

## CSRF flow
- NextAuth endpoints (`/api/auth/*`) use NextAuth's own built-in CSRF cookie + hidden field. Portal middleware exempts `/api/auth/*` from the double-submit check.
- Non-auth `/api/*` state-changing requests require header `x-csrf-token` matching the `csrf-token` cookie — verified working from the browser (observed in quotes/trades requests).

## What the cookie/session evidence says about the failure
All cookie mechanics work. Cross-origin CORS headers pass. Session JWE is issued and validated. Set-Cookie is accepted by the browser. `/api/me` returns the session body when the correct password is used.

Cookies are **not** the cause of the failure the user reported. The failure is upstream at the credentials provider (`BAD_PASSWORD`).
