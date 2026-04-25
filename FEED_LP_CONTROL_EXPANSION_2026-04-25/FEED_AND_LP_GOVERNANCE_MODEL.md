# Feed & LP Governance Model
**Date:** 2026-04-25
**Scope:** Localhost ATH Trader stack — Broker OS + InfraOS only.
**Mode:** Governance-Safe Control Expansion (no realm/safety rule weakened).

## Control Plane Hierarchy

| Plane         | Owner    | Powers                                                                                                              |
|---------------|----------|---------------------------------------------------------------------------------------------------------------------|
| Master        | InfraOS  | Provider registry, LP registry, secrets references (no raw secrets), tenant binding lifecycle, runtime mode, Twelve-only law. |
| Tenant-scoped | Broker   | View bound providers/LPs for **own tenant**. Trigger retest of own bindings. Read-only on registry/secrets.                 |
| End-user      | Client   | Zero access to feed/LP controls.                                                                                    |

## Hard Production Laws (preserved, not weakened)

| Law                                  | Where enforced                                                  | Status |
|--------------------------------------|------------------------------------------------------------------|--------|
| Twelve-only providerKey in PROD      | `aeronex-api/src/lib/runtime-mode.ts` + `feed-providers/[id]/route.ts` PATCH + `tenants/[id]/feed-bindings/route.ts` POST | ✅ enforced |
| Refuse to delete the last PROD Twelve binding | `tenants/[id]/feed-bindings/[providerId]/route.ts` DELETE | ✅ enforced |
| Failover between providers blocked in PROD | `feed-providers/[id]/route.ts` PATCH with action=failover | ✅ enforced |
| InfraOS realm guard on registry mutation  | `authorize({ realms: ["INFRAOS"], roles: INFRAOS_WRITE })` | ✅ enforced |
| BROKER realm cannot mutate registry      | realm guard at API boundary                                  | ✅ enforced |
| CLIENT realm cannot access feed/LP config | realm guard                                                  | ✅ enforced |
| All mutations are audited                | `audit({...})` call on every mutating handler                | ✅ enforced |
| Raw secrets never returned               | `sanitizeFeedProvider`, `auditSafeProviderPayload`           | ✅ enforced |

## Allowed Operations Matrix

| Operation                                       | InfraOS | Broker (own tenant) | Client |
|-------------------------------------------------|:-------:|:-------------------:|:------:|
| List feed providers (registry)                  | ✅      | ❌                   | ❌     |
| Add / remove feed provider                      | ✅      | ❌                   | ❌     |
| Enable / disable feed provider                  | ✅ (`enabled` flag — already in schema) | ❌ | ❌ |
| Mutate provider credentialRef                   | ✅      | ❌                   | ❌     |
| Run provider connection-test                    | ✅      | ❌ (uses retest-on-binding instead) | ❌ |
| List LPs (registry)                             | ✅      | ❌                   | ❌     |
| Add / remove LP                                 | ✅      | ❌                   | ❌     |
| Enable / disable LP                             | ✅ (via PATCH `enabled` toggle, mirrored to `state` until dedicated column lands) | ❌ | ❌ |
| Run LP connection-test                          | ✅      | ❌                   | ❌     |
| Add tenant feed binding                         | ✅      | ❌                   | ❌     |
| Delete tenant feed binding                      | ✅ (with PROD-Twelve hard lock) | ❌ | ❌ |
| Retest tenant feed binding                      | ✅      | ✅ (own tenant)       | ❌     |
| Add tenant LP binding                           | ✅      | ❌                   | ❌     |
| Delete tenant LP binding                        | ✅      | ❌                   | ❌     |
| Update LP binding routePolicy                   | ✅      | ❌                   | ❌     |
| Retest tenant LP binding                        | ✅      | ✅ (own tenant)       | ❌     |
| View own tenant feed/LP binding state           | ✅ (any) | ✅ (own)              | ❌     |
| View raw secret value                           | ❌ (never anywhere) | ❌            | ❌     |

## Soft-Disable Semantics (current implementation)

| Resource              | Mechanism                                                       | Notes |
|-----------------------|------------------------------------------------------------------|-------|
| `FeedProvider`        | `enabled: Boolean` column (default true)                         | Already in DB schema; PATCH supports it. |
| `LiquidityProvider`   | `state: ServiceState` — `RUNNING` enabled, `DOWN` disabled       | LP has no dedicated `enabled` column yet (see Roadmap). PATCH accepts `enabled` boolean and mirrors to state. |
| `TenantFeedBinding`   | Soft `isActive` — **not yet present in schema**. Today: DELETE to disable, POST to re-enable | Roadmap: add `isActive` + `disabledReason` + `lastChangedBy` columns. |
| `TenantLPBinding`     | Same as above                                                    | Same. |

## Confirmation Flow (UI rule)
- Toggling provider OFF → modal warning + audit at `WARN` severity.
- Removing the last PROD Twelve binding → hard refuse at API.
- Disabling LP routing → `state=DOWN` audited at `WARN`.
- Retest action — non-destructive, no confirm modal needed.

## Empty / Honest States
- No fake uptime, no fake LP success.
- LP & binding retest endpoints state plainly: *"No live FIX/REST heartbeat source wired — reporting persisted state only."*
- If a tenant has no bindings, the UI must render an honest "No feed/LP configured for this tenant" empty state.

## Roadmap (requires DB-owner role)
1. Add `LiquidityProvider.enabled Boolean @default(true)`.
2. Add `LiquidityProvider.lastConnectionTestAt/Status/Detail`.
3. Add `TenantFeedBinding.isActive`, `disabledReason`, `lastChangedBy`, `lastChangedAt`, plus retest fields.
4. Add same on `TenantLPBinding`.
5. Wire **soft-toggle** on tenant binding so Broker can enable/disable their own bindings without DELETE/POST round-trips and without risk of dropping the only PROD Twelve binding.

Until item 1–5 lands, soft-toggle of bindings remains an InfraOS-only DELETE/POST operation. This is governance-stricter, not weaker.
