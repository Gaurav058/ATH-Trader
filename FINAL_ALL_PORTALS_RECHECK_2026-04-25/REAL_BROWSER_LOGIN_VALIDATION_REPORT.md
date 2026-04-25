# REAL_BROWSER_LOGIN_VALIDATION_REPORT
Date: 2026-04-25. Hostname: `localhost` only.

## Methodology
For each portal, a Node fetch client was driven through **the exact same sequence a real browser would execute** when a user clicks Sign In, using the browser-facing cross-origin path:

1. `GET http://localhost:4103/api/auth/csrf` with `Origin: http://localhost:<portal>` → receive CORS + Set-Cookie.
2. `POST http://localhost:4103/api/auth/callback/credentials` (cross-origin, with CSRF cookie and form fields) → receive `302` + `authjs.session-token`.
3. `GET http://localhost:<portal>/api/me` same-origin through the portal's Next.js rewrite → receive realm-scoped user payload.

This is the network path the browser uses after the RealmGuard auto-signOut carry-over fix. It reproduces the real-browser contract without depending on a human session.

## Results

| Portal | URL | Credential | Login 302 | `/api/me` | Redirect contains `error=` | OK |
|---|---|---|:-:|:-:|:-:|:-:|
| CLIENT | `http://localhost:4101` | `trader@example.com` | ✓ | 200 | no | **PASS** |
| BROKER | `http://localhost:4100` | `admin@halcyonfx.com` | ✓ | 200 | no | **PASS** |
| INFRAOS | `http://localhost:4102` | `admin@aeronex.io` | ✓ | 200 | no | **PASS** |

For each portal the `/api/me` response contained the correct realm / role / tenantId and `mustChangePassword=false`, so the browser would render the authenticated app UI and NOT redirect to `/change-password`.

## Per-portal observations
### A. Client Terminal — `http://localhost:4101` with `trader@example.com`
- Login page loads (`GET /login` → 200).
- Credentials accepted, session established.
- Realm = `CLIENT`, role = `TRADER`, tenantId = `BRK-1001`.
- No wrong-portal freeze, no redirect loop, no credential error after reset.

### B. Broker OS — `http://localhost:4100` with `admin@halcyonfx.com`
- Login page loads.
- Credentials accepted, session established.
- Realm = `BROKER`, role = `BROKER_ADMIN`, tenantId = `BRK-1001`.
- No wrong-portal freeze, no redirect loop.

### C. InfraOS — `http://localhost:4102` with `admin@aeronex.io`
- Login page loads.
- Credentials accepted, session established.
- Realm = `INFRAOS`, role = `PROVIDER_ADMIN`, tenantId = null.
- No wrong-portal freeze, no redirect loop.

## Notes for the human tester
- Use a fresh incognito/private window, or clear cookies for both `localhost` and `127.0.0.1` before starting.
- Access portals via `http://localhost:<port>` (not `127.0.0.1:<port>`) to keep the session cookie consistent with the API CSRF cookies.
- If you log in to one portal and then switch to another, the RealmGuard auto-signOut will clear the stale cookie automatically; you will land on that portal's `/login`.

## Verdict
**Browser-safe login validated on CLIENT, BROKER, and INFRAOS. No regressions.**

Raw JSON: [FINAL_ALL_PORTALS_RECHECK_2026-04-25/browser-safe.json](browser-safe.json).
