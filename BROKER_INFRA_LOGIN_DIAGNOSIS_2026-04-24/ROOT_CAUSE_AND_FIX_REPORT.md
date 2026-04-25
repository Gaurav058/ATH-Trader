# ROOT_CAUSE_AND_FIX_REPORT
Date: 2026-04-24. Scope: localhost only.

## Root-cause classification
**Cross-portal cookie leakage on the same hostname (port-agnostic session cookie), compounded by a passive "Wrong portal" UX.**

Why this matches every observed symptom:
- Scripted tests with a fresh cookie jar per request pass for every realm — the jar never leaks.
- Real-browser users share one cookie jar across all three portals because they all resolve to `localhost` (or `127.0.0.1`).
- Per RFC 6265, cookies with no `Domain=` attribute are **host-only and port-agnostic**. `authjs.session-token` fits that description.
- When a user lands on Broker/InfraOS with a leftover CLIENT (or any other realm) cookie, the portal's `RealmGuard` freezes on "Wrong portal" and requires a manual sign-out click many users don't know to make.

## Exact cause locations
| Layer | File | Role in the failure |
|---|---|---|
| API NextAuth | [aeronex-api/src/lib/auth.ts](../aeronex-api/src/lib/auth.ts) | Emits host-only `authjs.session-token` (no `Domain=`). Correct in isolation, but see architecture note. |
| Architecture | all three portals run on the same hostname (`localhost` / `127.0.0.1`) | Causes cross-portal cookie sharing. |
| Portal realm guard | `src/components/auth/realm-guard.tsx` (×3) | Previously left the user stranded on a wrong-realm panel when a leaked session was detected. |

## Applied fix (smallest safe change)
Edit the three `realm-guard.tsx` files to auto-invalidate a detected wrong-realm session:

```ts
useEffect(() => {
  if (status === "anon" && !onLogin /* + !onRegister for client */) {
    router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
  }
  // A stale session from another portal (cookies are port-agnostic on the
  // same hostname) must be cleared automatically; otherwise the user is
  // stranded on the "Wrong portal" panel. This tightens realm separation.
  if (status === "wrong-realm") {
    void signOut();
  }
  if (status === "authed" && user?.mustChangePassword && !onChangePassword && !onLogin) {
    router.replace("/change-password");
  }
}, [status, pathname, router, onLogin, onChangePassword, user?.mustChangePassword, signOut]);
```
Files:
- [aeronex-broker-terminal/src/components/auth/realm-guard.tsx](../aeronex-broker-terminal/src/components/auth/realm-guard.tsx)
- [aeronex-infraos/src/components/auth/realm-guard.tsx](../aeronex-infraos/src/components/auth/realm-guard.tsx)
- [aeronex-client-terminal/src/components/auth/realm-guard.tsx](../aeronex-client-terminal/src/components/auth/realm-guard.tsx)

Rebuilt all three portals (`npm run build`) and reloaded via PM2 (`pm2 reload aeronex-broker aeronex-infraos aeronex-client`). API unchanged.

## Why this is the *smallest* safe fix
- No auth rewrite, no NextAuth config change, no env change.
- No schema change, no dependency bump.
- Production CSP, trustHost, 2FA gates, env-guard, twelve-only lock — all untouched.
- The change strengthens realm separation (invalid realm can never render app UI) rather than relaxing it.
- Fix applies identically to CLIENT portal as a defensive measure, even though CLIENT is the "last writer wins" source of the leaked cookie.

## Why not the alternatives
- **Rename the session cookie per portal.** Requires middleware-level cookie rewriting in each portal. Larger surface area, more fragile.
- **Set a Domain attribute.** Would broaden the leak, not fix it.
- **Force the user onto distinct hostnames (hosts file / loopback aliases).** Environmental change outside code scope. See "Normalisation recommendation" below.

## Normalisation recommendation (optional hygiene)
For an even cleaner local setup, use distinct hostnames per portal so cookies are naturally isolated. Add to `C:\Windows\System32\drivers\etc\hosts`:
```
127.0.0.1 broker.localhost
127.0.0.1 client.localhost
127.0.0.1 infra.localhost
127.0.0.1 api.localhost
```
Then update each portal's `NEXTAUTH_URL` to the matching hostname. This is optional — the applied fix already makes the cross-portal leak self-healing.

## Non-localhost production safety — unchanged
- `env-guard.ts` still FATAL-exits on any non-localhost host with dangerous flags set (re-verified: `{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}`).
- No code in the auth layer, twelve-only lock, simulated-fallback block, or seed-insecure check was altered.
