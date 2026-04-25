# LOCAL_AUTH_RETEST_RESULTS
Scope: localhost / dev only. Date: 2026-04-24.

Vehicle: [scripts/local-auth-retest.mjs](../scripts/local-auth-retest.mjs) — NextAuth v5 CSRF + form-urlencoded flow against `http://127.0.0.1:4103`.

## Login matrix (no TOTP supplied — localhost bypass active)

| # | Realm | Email | Login | Session | Realm check | Role check | tenantId check | mustChangePassword |
|--:|---|---|--:|--:|---|---|---|---|
| 1 | CLIENT | trader@example.com | 302 | 200 | CLIENT ✓ | TRADER ✓ | BRK-1001 ✓ | true ✓ |
| 2 | BROKER | admin@halcyonfx.com | 302 | 200 | BROKER ✓ | BROKER_ADMIN ✓ | BRK-1001 ✓ | true ✓ |
| 3 | BROKER | manager@halcyonfx.com | 302 | 200 | BROKER ✓ | BROKER_MANAGER ✓ | BRK-1001 ✓ | true ✓ |
| 4 | INFRAOS | admin@aeronex.io | 302 | 200 | INFRAOS ✓ | PROVIDER_ADMIN ✓ | null ✓ | true ✓ |
| 5 | INFRAOS | security@aeronex.io | 302 | 200 | INFRAOS ✓ | SECURITY ✓ | null ✓ | true ✓ |
| 6 | INFRAOS | support@aeronex.io | 302 | 200 | INFRAOS ✓ | SUPPORT ✓ | null ✓ | true ✓ |

**6/6 logins pass without TOTP code** — the localhost bypass is working exactly as intended.

## Localhost-only bypass gate
Flag honoured only when `NEXTAUTH_URL` matches `/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i`. See [aeronex-api/src/lib/auth.ts](../aeronex-api/src/lib/auth.ts):
```ts
const skipTotpForLocalTesting =
  !isProdHost &&
  (process.env.DISABLE_2FA_FOR_LOCAL_TESTING === "1" || isLocalAuthHost);
```
Current runtime: `NEXTAUTH_URL=http://localhost:4103`, `DISABLE_2FA_FOR_LOCAL_TESTING=1`, `NODE_ENV=production`.

## Failures
None.
