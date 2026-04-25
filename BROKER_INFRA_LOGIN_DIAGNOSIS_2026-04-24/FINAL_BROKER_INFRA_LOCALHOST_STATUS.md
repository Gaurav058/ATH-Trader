# FINAL_BROKER_INFRA_LOCALHOST_STATUS
Date: 2026-04-24.

## Final verdict
# **BROKER / INFRA LOCALHOST — PASS**

Both Broker OS (`:4100`) and InfraOS (`:4102`) authenticate correctly end-to-end on localhost after the surgical RealmGuard fix. The Client Terminal (`:4101`) retains the same behaviour. No regression elsewhere.

---

## Exact failure reproduced
Real-browser users arriving at Broker OS or InfraOS with a pre-existing session cookie from another portal (because all three portals share the `localhost` / `127.0.0.1` hostname and NextAuth emits a host-only, port-agnostic `authjs.session-token`) were stranded on a "Wrong portal" panel. Scripted tests did not reproduce this because each probe used a fresh cookie jar.

## Exact root cause
Cross-portal cookie leakage on the same hostname (RFC 6265 port-agnostic cookies), combined with a passive "Wrong portal" screen in `RealmGuard` that required a manual sign-out click.

## Exact file/config/runtime cause
- File: `aeronex-*-terminal|infraos/src/components/auth/realm-guard.tsx` — passively rendered a "Wrong portal" panel.
- Architecture: all portals co-hosted on a single hostname with one session cookie name.
- Runtime: no code bug in `auth.ts`, env, middleware, or NextAuth config itself.

## Exact fix applied
Added `if (status === "wrong-realm") { void signOut(); }` inside the `useEffect` in all three `realm-guard.tsx` files (Broker, InfraOS, Client) and included `signOut` in the dependency list. Rebuilt each portal (`npm run build`) and reloaded via PM2. API unchanged. Env unchanged. No other file touched.

## Retest result
- 6/6 realm logins: **302 login → 200 session**, correct realm / role / tenantId / mustChangePassword for every user.
- Realm boundaries: CLIENT & BROKER → InfraOS endpoints = **403**; INFRAOS → InfraOS endpoints = **200**; CLIENT → trades scoped to `BRK-1001`; quotes open.
- 2FA localhost bypass still intact, still localhost-gated.
- Prod safety rail negative test: **5/5 PASS**, env-guard FATAL exit code `1` preserved.
- PM2: 4/4 online, no startup errors.

## Optional hygiene (not required for PASS)
Normalise the local setup onto distinct hostnames per portal (e.g. `broker.localhost`, `client.localhost`, `infra.localhost`, `api.localhost` via the hosts file) so cookies are isolated by default. The applied RealmGuard fix already makes the cross-portal leak self-healing even without this.

---

**Broker OS and InfraOS localhost: PASS.**
