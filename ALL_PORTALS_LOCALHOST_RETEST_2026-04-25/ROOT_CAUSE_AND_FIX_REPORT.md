# ROOT_CAUSE_AND_FIX_REPORT
Date: 2026-04-25. Scope: localhost only.

## Root cause (verbatim)
**Credential drift on localhost test users caused by `mustChangePassword=true` being re-applied on every password reset.** When a tester actually logged in through the browser with a seeded password, the portal's RealmGuard honored `mustChangePassword` by redirecting to `/change-password`. The user changed the password in-browser, overwriting the seeded bcrypt hash. Any later attempt to log in with the documented seed password (`ChangeMe-…-99!`) then produced `BAD_PASSWORD` → `CredentialsSignin` → "all portals failing".

Evidence (LoginEvent, most recent first, abridged):
```
trader@example.com  BAD_PASSWORD  ::1  ← browser, after change-password flow
trader@example.com  SUCCESS       ::1
trader@example.com  BAD_PASSWORD  ::1
trader@example.com  BAD_PASSWORD  ::1
manager@halcyonfx.com BAD_PASSWORD ::1
```
Only `BAD_PASSWORD` and `SUCCESS`. No 403/429/500/callback errors.

## What the root cause is NOT
- Not an auth code bug (NextAuth flow validated end-to-end).
- Not a CORS problem (origin whitelisted, ACAO + ACAC: true emitted).
- Not a CSRF mismatch (CSRF failure path never fires on any probe).
- Not a cookie scope problem (host-only `localhost` cookie works across all four ports through the Next.js rewrite).
- Not a middleware/realm-guard bug (RealmGuard auto-signOut patch from the prior pass still active and intact).
- Not stale `.next` / stale env (rebuilt and `pm2 reload` performed for all three portals earlier; PM2 online 4/4).
- Not a `localhost` vs `127.0.0.1` split (api-client normalizes auth traffic to `http://localhost:4103`).

## Exact fix applied (smallest safe change)
File: [aeronex-api/scripts/reset-local-test-users.ts](../aeronex-api/scripts/reset-local-test-users.ts)

Change: flip `mustChangePassword` from `true` to `false` when resetting the seeded test accounts, so the seed password is not forced to be changed by the portal's `/change-password` redirect. This keeps the documented seed credentials usable across repeated browser sessions.

```diff
 data: {
   passwordHash,
-  mustChangePassword: true,
+  // Localhost test users: keep mustChangePassword = false so the
+  // browser change-password flow never mutates the seed hash out
+  // from under the tester. LOCAL DEV convenience only; prod users
+  // are created through onboarding and still force a password change
+  // on first login.
+  mustChangePassword: false,
   twoFactorEnabled: false,
   twoFactorSecret: null,
 },
```

Ran the script once against the local DB: **8/8 users updated**, `mustChangePassword=false`, `twoFactorEnabled=false`, seed bcrypt hashes reinstated.

## Why this is the smallest safe fix
- Scope: one file, one boolean change, confined to a LOCAL DEV reset script.
- Does **not** modify the `User.mustChangePassword` column, the auth code, the realm guard, or the password-change route.
- Does **not** affect production: onboarding, admin-created users, and real password resets still set `mustChangePassword=true`. The env-guard FATAL gate still blocks dangerous flags outside localhost (verified).
- Does **not** weaken 2FA enforcement outside localhost (`DISABLE_2FA_FOR_LOCAL_TESTING=1` is still localhost-only; the bypass condition in `auth.ts` is unchanged).
- Does **not** weaken realm boundaries: CLIENT/BROKER/INFRAOS endpoint isolation untouched and re-verified.

## Complementary safeguards already in place from the prior pass
- RealmGuard auto-signOut on `wrong-realm` in all three portals — still in place, prevents the cross-port cookie-leak symptom from stranding a user.
- NextAuth `trustHost: true`, CORS allow-list covering both `localhost` and `127.0.0.1`, CSRF double-submit on non-auth API.

## Operator action for testers
After running the reset once (`npx tsx aeronex-api/scripts/reset-local-test-users.ts`), use the documented seed passwords. The browser will no longer push users into `/change-password` on the next successful login, so the hashes remain stable for repeat testing.
