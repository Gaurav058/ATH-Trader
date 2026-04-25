# FINAL_LOCALHOST_LOGIN_STATUS
Date: 2026-04-25.

## Final verdict
# **ALL PORTALS LOCALHOST — PASS**

Client Terminal (`:4101`), Broker OS (`:4100`), and InfraOS (`:4102`) all authenticate end-to-end on localhost with the documented seed credentials. Realm isolation intact. 2FA-bypass localhost-only. Production safety rails intact.

---

## What was actually failing
Testers could not log in with the documented seed passwords. The API's `LoginEvent` rows show `BAD_PASSWORD` (not CSRF/CORS/realm/500) for the affected browser sessions, proving the request reached the credentials provider and the bcrypt compare returned `false`. Root cause: the reset script was re-arming `mustChangePassword=true`, so every successful browser login pushed testers through `/change-password`, which rewrote the seed hash. The documented seed password then no longer worked on the next attempt.

## What was fixed
- [aeronex-api/scripts/reset-local-test-users.ts](../aeronex-api/scripts/reset-local-test-users.ts) — set `mustChangePassword: false` for the 8 localhost test users during reset.
- Ran the reset → 8/8 users updated (seed bcrypt hashes restored, `mustChangePassword=false`, `twoFactorEnabled=false`).

That is the entire change. No touches to auth code, env, middleware, realm guards, API routes, CORS, or CSRF.

Carry-over fix from the prior pass remains active: RealmGuard auto-signOut on `status === "wrong-realm"` in all three portals, so a leaked cross-port cookie cannot strand a user.

## What did NOT change (security posture preserved)
- `NEXTAUTH_URL` values, CORS allow-list, CSRF double-submit logic, cookie attributes — unchanged.
- `DISABLE_2FA_FOR_LOCAL_TESTING=1` still gated by `isLocalAuthHost(NEXTAUTH_URL)`.
- `env-guard.ts` still FATAL-exits with code `1` on any non-localhost host when dangerous flags are set.
- Realm boundaries: CLIENT+BROKER get 403 on InfraOS endpoints; INFRAOS gets 200. CLIENT trades remain tenant-scoped to `BRK-1001`.
- Production provider allow-list (`twelve-only`) and internal-simulated fallback block still enforced.

## Retest summary
- 6/6 logins 302→200 on all three realms.
- Realm probes: CLIENT 403×3 on InfraOS paths, BROKER 403×3, INFRAOS 200×3.
- Cross-origin CSRF+login from `Origin: http://localhost:4100` to API succeeds and is consumable through the portal rewrite.
- 2FA bypass localhost-gated.
- Prod safety rail 5/5 pass.
- PM2 4/4 online, no runtime errors, only benign prior `CredentialsSignin` entries in the API error log.

## Operator runbook after any forced password change
```
cd aeronex-api
npx tsx scripts/reset-local-test-users.ts
```
Restores seed passwords for the 8 localhost test users without re-triggering the force-change flow.

---

**ALL PORTALS LOCALHOST — PASS.**
