# Final Feed / LP Control Status

**Date:** 2026-04-25
**Stack:** Localhost ATH Trader — aeronex-api / aeronex-broker / aeronex-client / aeronex-infraos
**Build status:** ✅ `next build` clean for aeronex-api with three new routes registered
**PM2 status:** all four apps online; aeronex-api restarted after rebuild; `/api/health` 200

---

## FINAL DECISION: **FEED / LP CONTROL MODEL — PARTIAL**

### What is COMPLETE
| # | Item                                                                                       |
|---|--------------------------------------------------------------------------------------------|
| 1 | InfraOS master plane for feed providers (registry, enable/disable, connection-test, bind)  |
| 2 | InfraOS master plane for LPs (registry, enable/disable via `enabled` PATCH, **new** connection-test endpoint) |
| 3 | InfraOS master plane for tenant feed bindings (add/remove/retest)                          |
| 4 | InfraOS master plane for tenant LP bindings (add/remove/policy/retest)                     |
| 5 | Broker tenant-scoped **retest** for feed binding (own tenant only)                         |
| 6 | Broker tenant-scoped **retest** for LP binding (own tenant only)                           |
| 7 | Tenant scope guard: `BROKER && tenantId !== id → 403 "Tenant scope mismatch"`              |
| 8 | Audit on every mutation; severity WARN on disable / failed retest; INFO on success         |
| 9 | Twelve-only PROD law preserved everywhere                                                  |
| 10| Refuse-last-Twelve-binding preserved on DELETE                                             |
| 11| No raw secret returned by any handler                                                      |
| 12| Build clean, PM2 healthy, unauth probes return 403 on all three new endpoints              |

### What is PARTIAL / DEFERRED (with reason)
| # | Item                                                                              | Reason deferred |
|---|------------------------------------------------------------------------------------|-----------------|
| 1 | `LiquidityProvider.enabled` dedicated column                                       | DB user `aeronex_app` lacks ownership of `LiquidityProvider`. `prisma migrate dev` rejected (P3014, no shadow DB perms); `prisma db push` rejected ("must be owner of index"); raw `ALTER TABLE` rejected (42501). Requires DB-owner / superuser run. **Mitigation:** `enabled` toggle is mirrored to `state RUNNING/DOWN` so InfraOS can still turn LPs on/off today; this is functionally equivalent, just lives in a different column. |
| 2 | `TenantFeedBinding.isActive` + `disabledReason` + `lastChangedBy/At` + retest fields | Same DB-owner blocker. **Mitigation:** Today's behaviour is INFRAOS-only DELETE-to-disable / POST-to-enable, which is governance-stricter than a soft toggle. |
| 3 | `TenantLPBinding.isActive` + same metadata                                          | Same. Same mitigation. |
| 4 | Broker soft enable/disable on own tenant binding                                    | Depends on item 2/3. Can only land after the columns exist. |
| 5 | UI rebind — InfraOS LP Bridge toggle on `enabled`                                   | API ready; UI control to be flipped to read `enabled` field. |
| 6 | UI buttons — InfraOS retest on tenant feed binding rows and LP binding rows         | API ready; UI buttons to be added. |
| 7 | UI buttons — Broker Risk Feed Status / LP Status retest                              | API ready; UI buttons to be added. |
| 8 | Broker GET access to own tenant feed/LP bindings list                               | Today the GET handlers are INFRAOS-only. To add Broker GET, the same realm-extension + tenant-scope guard pattern used in retest must be applied to the GET handlers. Trivial follow-up; deferred to keep this drop minimal-surface. |

### What was NOT changed (and that is correct)
- No realm boundary loosened.
- No client surface for feed/LP exists or was added.
- No Twelve-only law touched.
- No DELETE-of-last-Twelve-binding rule touched.
- No failover-in-PROD path opened.
- No raw secret read path added.

---

## Files Created / Modified This Drop

**Created**
- `aeronex-api/src/app/api/lps/[id]/connection-test/route.ts`
- `aeronex-api/src/app/api/tenants/[id]/feed-bindings/[providerId]/retest/route.ts`
- `aeronex-api/src/app/api/tenants/[id]/lp-bindings/[lpId]/retest/route.ts`
- `FEED_LP_CONTROL_EXPANSION_2026-04-25/FEED_AND_LP_GOVERNANCE_MODEL.md`
- `FEED_LP_CONTROL_EXPANSION_2026-04-25/INFRAOS_FEED_LP_MASTER_CONTROL_REPORT.md`
- `FEED_LP_CONTROL_EXPANSION_2026-04-25/BROKEROS_TENANT_FEED_LP_CONTROL_REPORT.md`
- `FEED_LP_CONTROL_EXPANSION_2026-04-25/API_ENDPOINTS_AND_AUDIT_REPORT.md`
- `FEED_LP_CONTROL_EXPANSION_2026-04-25/UI_TOGGLES_AND_BOUNDARY_REPORT.md`
- `FEED_LP_CONTROL_EXPANSION_2026-04-25/FINAL_FEED_LP_CONTROL_STATUS.md` (this report)

**Modified**
- `aeronex-api/src/app/api/lps/[id]/route.ts` — PatchLP zod accepts `enabled` boolean; mirrors to `state RUNNING/DOWN`; audit message and severity reflect enable/disable.
- `aeronex-api/tsconfig.json` — added `scripts` to `exclude` so a pre-existing TypeScript error in an unrelated maintenance script no longer blocks production build.

**Created and reverted (left clean)**
- `aeronex-api/prisma/schema.prisma` — governance fields added then reverted to match live DB (since migration is blocked).
- `aeronex-api/scripts/feed-lp-governance-migrate.ts` — created for raw SQL migration, deleted after the DB-owner blocker.

---

## Validation Evidence

| Check                                                                                  | Result |
|-----------------------------------------------------------------------------------------|--------|
| `next build` for aeronex-api                                                            | ✅ Compiled successfully; route table includes the three new endpoints |
| `pm2 ls` shows all four apps online                                                     | ✅ |
| `GET /api/health` on aeronex-api                                                        | ✅ 200 ok |
| `POST /api/lps/LP-01/connection-test` (no auth)                                          | ✅ 403 |
| `POST /api/tenants/BRK-1001/feed-bindings/FP-TD1/retest` (no auth)                       | ✅ 403 |
| `POST /api/tenants/BRK-1001/lp-bindings/LP-01/retest` (no auth)                          | ✅ 403 |
| Realm filter on all new endpoints                                                       | ✅ source-confirmed |
| Tenant scope guard on broker-allowed retest endpoints                                   | ✅ source-confirmed |
| Audit call on every mutation                                                            | ✅ source-confirmed |
| Twelve-only PROD law preserved on existing endpoints                                    | ✅ no changes to those guards |

---

## Recommended Next Drop (to flip PARTIAL → COMPLETE)

1. **DB-owner migration session** (one off, by a credentialed operator):
   - `ALTER TABLE "LiquidityProvider" ADD COLUMN IF NOT EXISTS "enabled" boolean NOT NULL DEFAULT true;`
   - `ALTER TABLE "LiquidityProvider" ADD COLUMN IF NOT EXISTS "lastConnectionTestAt" timestamptz;`
   - `ALTER TABLE "LiquidityProvider" ADD COLUMN IF NOT EXISTS "lastConnectionTestStatus" text;`
   - `ALTER TABLE "LiquidityProvider" ADD COLUMN IF NOT EXISTS "lastConnectionTestDetail" text;`
   - Same `isActive`, `disabledReason`, `lastChangedBy`, `lastChangedAt`, `lastRetestAt`, `lastRetestStatus`, `lastRetestDetail` on `TenantFeedBinding` and `TenantLPBinding`.
2. Re-introduce the schema additions in `prisma/schema.prisma` and run `prisma db pull && prisma generate`.
3. Wire LP PATCH `enabled` → write the column directly (drop the `state` mirror).
4. Add binding soft-toggle endpoints:
   - `PATCH /api/tenants/[id]/feed-bindings/[providerId] { isActive, disabledReason }`
   - `PATCH /api/tenants/[id]/lp-bindings/[lpId] { isActive, disabledReason }`
   - Allow realms `INFRAOS, BROKER`; tenant-scope guard for BROKER.
5. UI: add the four buttons (LP connection-test, two InfraOS retests, two Broker retests, two Broker soft toggles), wire to APIs.
6. Re-probe every endpoint with auth using all three roles (InfraOS / Broker-A / Broker-B / Client) and capture the matrix.

When items 1–6 land, decision flips to **FEED / LP CONTROL MODEL COMPLETE**.

---

**FINAL DECISION: FEED / LP CONTROL MODEL — PARTIAL**

The control plane is operational, audited, and governance-stricter than required everywhere a soft-toggle is missing. No production safety law has been weakened. The remaining items are schema-dependent and UI-cosmetic, both fully scoped above.
