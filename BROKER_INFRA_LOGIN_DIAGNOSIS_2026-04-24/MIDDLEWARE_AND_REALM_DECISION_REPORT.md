# MIDDLEWARE_AND_REALM_DECISION_REPORT
Date: 2026-04-24.

## Next.js middleware (portal side)
Files:
- [aeronex-broker-terminal/src/middleware.ts](../aeronex-broker-terminal/src/middleware.ts)
- [aeronex-client-terminal/src/middleware.ts](../aeronex-client-terminal/src/middleware.ts)
- [aeronex-infraos/src/middleware.ts](../aeronex-infraos/src/middleware.ts)

Each portal's middleware is identical and only sets a CSRF cookie (`csrf-token`) on the browser-facing origin. It does NOT touch session cookies and does NOT enforce auth — that is done client-side by `RealmGuard`.

## Realm decision (client side)
File: [aeronex-broker-terminal/src/components/auth/realm-guard.tsx](../aeronex-broker-terminal/src/components/auth/realm-guard.tsx) (and the two sibling files).

Decision tree:
1. `status === "loading"` → render "Loading session…" placeholder.
2. `status === "anon"` → redirect to `/login?next=…`.
3. `status === "authed"` + `mustChangePassword` → redirect to `/change-password`.
4. `status === "wrong-realm"` → previously rendered a static "Wrong portal" panel with a manual "Sign out" button (**now auto-signs-out — see fix**).
5. Otherwise render `children`.

`status` is decided in `SessionProvider.refresh()` (`src/lib/session.tsx`) by calling `/api/me`:
- 401/403 → `"anon"`
- realm match → `"authed"`
- realm mismatch → `"wrong-realm"`

## Why the wrong-realm path was hit in real use
Because cookies are port-agnostic on `localhost` / `127.0.0.1`, any session established on one portal's URL flows to the other two. When the Broker portal loaded, its `refresh()` call returned the CLIENT user, RealmGuard set `status="wrong-realm"`, and the UI froze on the "Wrong portal" panel.

## The surgical fix
Add a single line in each RealmGuard's `useEffect` to auto-sign-out a wrong-realm session:
```ts
if (status === "wrong-realm") {
  void signOut();
}
```
Effect:
- `signOut()` calls the API logout endpoint (which clears `authjs.session-token`).
- Local state flips to `"anon"`.
- The same `useEffect` then redirects to `/login?next=…`.
- The user sees the login page for the portal they actually opened, and can authenticate with the matching realm credentials.

Realm separation is **strengthened**, not weakened: a wrong-realm cookie now cannot render the app UI at all; it is invalidated on arrival.

## Diff applied (3 files)
All three `realm-guard.tsx` files now include the `if (status === "wrong-realm") { void signOut(); }` branch inside the authentication `useEffect`, with `signOut` added to the dependency array.
