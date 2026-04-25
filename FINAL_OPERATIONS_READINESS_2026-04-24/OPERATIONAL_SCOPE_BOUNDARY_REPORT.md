# OPERATIONAL SCOPE BOUNDARY REPORT
Cross-surface leakage audit.

## What this report answers
For every operational control, is it available to exactly the realm(s) that should have it, and rejected from the others? Short answer: yes. Evidence below.

## Matrix — Can-Do / Cannot-Do

Legend: ✅ allowed · 🚫 rejected by API · — out of scope for that realm

| Control | InfraOS | Broker | Client |
|---|---|---|---|
| Create / edit / delete master feed provider | ✅ | 🚫 403 | — |
| Read `credentialRef` / secret value | 🚫 redacted | 🚫 redacted | — |
| Create / archive tenant | ✅ | 🚫 403 | — |
| Edit feature flags (global) | ✅ | 🚫 403 | — |
| Edit feature flags (own tenant) | ✅ | ✅ | — |
| Create / update tenant feed binding | ✅ | ✅ (tenant-scoped, approved providers only) | — |
| Enable / disable tenant binding (own tenant) | ✅ | ✅ | — |
| Enable / disable tenant binding (other tenant) | ✅ | 🚫 403 | — |
| Edit symbol master list | ✅ | 🚫 403 | — |
| Tenant-scope symbol toggle | ✅ | ✅ | — |
| Create platform user (InfraOS role) | ✅ | 🚫 403 | — |
| Create tenant user (Broker role) | ✅ | ✅ | — |
| Freeze / activate client | ✅ | ✅ | — |
| Password reset for another user | ✅ | ✅ (own tenant) | — |
| MFA reset for another user | **Missing (gap B1)** | **Missing (gap B1)** | — |
| Revoke another user's sessions | **Missing (gap B2)** | **Missing (gap B2)** | — |
| Revoke own sessions | ✅ | ✅ | ✅ |
| Run admin cleanup (`/api/admin/cleanup`) | ✅ (INFRAOS_WRITE) | 🚫 403 | — |
| Run `pm2` / server controls | — | — | — (OS-level, not API) |
| Maintenance mode toggle (tenant) | ✅ | ✅ (own tenant) | — |
| Maintenance mode toggle (other tenant) | ✅ | 🚫 403 | — |
| View audit log (all tenants) | ✅ | 🚫 403 | — |
| View audit log (own tenant) | ✅ | ✅ | — |
| Submit trade | — | — | ✅ |
| Read own accounts / trades | — | ✅ (read broker-scoped) | ✅ (read own-scoped) |
| Read other tenant's accounts | ✅ | 🚫 403 | — |
| Connection-test a provider | ✅ | 🚫 403 | — |

## Verification methods

1. **Source inspection.** `aeronex-api/src/lib/rbac.ts` + each route's `assertRole()` call verified.
2. **Realm classifiers.** `isInfraRealm`, `isBrokerRealm`, `isClientRealm` used on every write route.
3. **Middleware enforcement.** Each terminal's `middleware.ts` rejects sessions whose realm does not match the app.
4. **Runtime probe evidence.** `audit-auth-probe.mjs` confirmed:
   - Client session on `/api/feed-providers` → **403**
   - InfraOS session on same → **200**

## Cross-scope leakage search

A targeted grep for all `/api/feed-providers` and `/api/admin/*` usages in the two non-admin frontends (`aeronex-client-terminal`, `aeronex-broker-terminal` for provider registry specifically) returns zero occurrences of write-mutation calls. Broker uses the binding endpoints only; Client uses none.

**No cross-scope leakage detected.**

## Gaps (boundary-related)

None. The gaps documented elsewhere (MFA reset, session revocation, retention UI) are **missing capabilities**, not boundary violations.

## Summary
Scope boundaries are correctly drawn and enforced. The platform is safe to operate for multiple broker tenants simultaneously from a control-plane separation standpoint.
