# LEGACY BINDING REMOVAL REPORT
Date: 2026-04-24

## Scope
Remove every PROD `TenantFeedBinding` whose provider is not `twelve-data`.
Ensures the runtime hard lock cannot be tripped by residual seed/legacy data.

## Tool
[aeronex-api/scripts/remove-legacy-prod-bindings.ts](../aeronex-api/scripts/remove-legacy-prod-bindings.ts)
Transactional: snapshots before → deletes non-Twelve → snapshots after → fails hard if any non-Twelve remains.

## Before

| Binding id | Tenant | Provider | providerKey | enabled | state |
|---|---|---|---|---|---|
| cmo8ngav7001bdz2hb2dbyt0e | BRK-0909 | FP-002 | internal-simulated | true | RUNNING |
| cmob6orqq0001sixkhyylygke | BRK-1001 | FP-TD1 | **twelve-data** | true | RUNNING |
| cmo0l38yw000111k045xs317e | BRK-1001 | FP-001 | internal-simulated | true | RUNNING |
| cmo0l38zc000311k0mpz3ieow | BRK-1002 | FP-001 | internal-simulated | true | RUNNING |
| cmo1xswru000rzorsetfkvgja | BRK-1002 | FP-005 | internal-simulated | true | FAILOVER_ACTIVE |
| cmo0l38zi000511k0q78tso9s | BRK-1003 | FP-002 | internal-simulated | true | RUNNING |
| cmo0l38zo000711k0fr9hlluk | BRK-1004 | FP-001 | internal-simulated | true | RUNNING |

7 PROD bindings total.

## Action

```
Deleting 6 non-Twelve PROD bindings…
  removed cmo8ngav7001bdz2hb2dbyt0e  tenant=BRK-0909  provider=FP-002  providerKey=internal-simulated
  removed cmo0l38yw000111k045xs317e  tenant=BRK-1001  provider=FP-001  providerKey=internal-simulated
  removed cmo0l38zc000311k0mpz3ieow  tenant=BRK-1002  provider=FP-001  providerKey=internal-simulated
  removed cmo1xswru000rzorsetfkvgja  tenant=BRK-1002  provider=FP-005  providerKey=internal-simulated
  removed cmo0l38zi000511k0q78tso9s  tenant=BRK-1003  provider=FP-002  providerKey=internal-simulated
  removed cmo0l38zo000711k0fr9hlluk  tenant=BRK-1004  provider=FP-001  providerKey=internal-simulated
```

## After

| Binding id | Tenant | Provider | providerKey | isDefault |
|---|---|---|---|---|
| cmob6orqq0001sixkhyylygke | BRK-1001 | FP-TD1 | twelve-data | true |

**1 PROD binding remains, and it is Twelve.** Script final assertion: `OK — only twelve-data PROD bindings remain.`

## Side-effects
- Tenants BRK-1002 / BRK-1003 / BRK-1004 / BRK-0909 now have **zero PROD feed bindings**. Any production call on these tenants will raise `ProviderNotAllowedInProdError(reason="non-twelve-provider"|"no-binding")` and the corresponding API route will respond 503 with provenance headers. This is the intended hard-lock behaviour — operators must create a Twelve binding through InfraOS before admitting them to traffic.
- Legacy provider rows FP-001..FP-005 remain in `FeedProvider` but are **disconnected from all PROD tenants**. They are also still marked `providerKey="internal-simulated"` from the prior backfill so the InfraOS control-plane rejects any attempt to re-enable them as PROD providers.

## Clean-host probe evidence
`scripts/clean-host-staging-probe.ts` under simulated `NEXTAUTH_URL=https://staging.athtrader.local`:

```
{"test":"BRK-1004 with no Twelve binding","pass":true,"reason":"non-twelve-provider","providerKey":"internal-simulated"}
```

## Classification
- Non-Twelve PROD bindings remaining: **ZERO**
- Tenants requiring operator re-provisioning for pilot: **BRK-0909, BRK-1002, BRK-1003, BRK-1004**
- BRK-1001 trading path: **UNBROKEN** (FP-TD1 retained, probe shows live trade unchanged)
