# SURGICAL_FIX_IF_ANY
Date: 2026-04-25.

## Fixes applied in this pass
**None.** The previously applied fixes (04-24) are still in place and validated:

1. RealmGuard auto-signOut on `status === "wrong-realm"` in all three portals (`aeronex-broker-terminal`, `aeronex-client-terminal`, `aeronex-infraos`).
2. `aeronex-api/scripts/reset-local-test-users.ts` sets `mustChangePassword=false` for the 8 localhost test users.

During this final pass, all checks passed on the first attempt after a clean `pm2 reload all`. No new failure was reproduced. No new code, env, config, or schema change was made.

## Why no additional fix was required
- Config: clean, matches localhost contract.
- Restart: graceful reload, 4/4 online, no crash loop.
- Health: all four endpoints `200`.
- Reset: 8/8 users restored.
- Scripted auth: 6/6 login + all realm probes correct.
- Browser-safe e2e: 3/3 portals pass.
- Security rails: all green.

## Verdict
**No surgical fix needed. Prior fixes remain sufficient.**
