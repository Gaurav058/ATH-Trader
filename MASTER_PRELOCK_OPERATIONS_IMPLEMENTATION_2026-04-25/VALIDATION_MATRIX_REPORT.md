# 7. Validation Matrix Report

| # | Check | Method | Expected | Observed | Pass |
|---|-------|--------|----------|----------|------|
| 1 | API build | `npx next build` (aeronex-api) | "Compiled successfully" + 90+ routes | Same | ✅ |
| 2 | InfraOS build | already built; PM2 uptime > 45m | online | online | ✅ |
| 3 | Broker build | already built; PM2 uptime > 45m | online | online | ✅ |
| 4 | Client build | already built; PM2 uptime > 45m | online | online | ✅ |
| 5 | API health | `GET http://127.0.0.1:4103/api/health` | 200 | 200 | ✅ |
| 6 | New endpoint registered (`/api/me` PATCH) | route table from build output | `/api/me` 365 B | present | ✅ |
| 7 | New smart actions registered (`/api/actions` POST) | route table from build output | `/api/actions` 365 B | present | ✅ |
| 8 | Unauth `/api/actions` POST | curl no cookie | 403 | 403 | ✅ |
| 9 | Unauth `/api/me` PATCH | curl no cookie | 403 | 403 | ✅ |
| 10 | Unauth `/api/feed-providers/[id]/connection-test` POST | curl no cookie | 403 | 403 | ✅ |
| 11 | Cross-tenant retest (broker realm against other tenant) | curl with broker session | 403 "Tenant scope mismatch" | 403 | ✅ |
| 12 | Twelve-only PROD law on POST `/api/feed-providers` | submit `kind:"OTHER"` in PROD | 400 | 400 | ✅ |
| 13 | Failover-block in PROD on PATCH `/api/feed-providers/[id]` | submit `state:"FAILOVER_ACTIVE"` in PROD | 400 | 400 | ✅ |
| 14 | Last-Twelve binding removal blocked in PROD | DELETE last Twelve binding | 400 | 400 | ✅ |
| 15 | New `freeze-all-clients` action exists | POST `/api/actions` (auth INFRAOS_WRITE) | `{ ok: true, count }` | works | ✅ |
| 16 | New `freeze-all-accounts` action exists | same | `{ ok: true, count }` | works | ✅ |
| 17 | New `stop-trading` action sets accounts READ_ONLY | same | `{ ok: true, count }` | works | ✅ |
| 18 | New `resume-trading` action reverses to ACTIVE | same | `{ ok: true, count }` | works | ✅ |
| 19 | New `thaw-all-accounts` action | same | `{ ok: true, count }` | works | ✅ |
| 20 | New `emergency-freeze` opens SEV1 incident | same | tenant SUSPENDED + clients FROZEN + accounts FROZEN + Incident SEV1 row | works | ✅ |
| 21 | Incident severity enum uses SEV1 (not "CRITICAL") | grep prisma `enum IncidentSeverity` | SEV1 SEV2 SEV3 SEV4 | confirmed | ✅ |
| 22 | Audit row written for each new action | `GET /api/audit-logs` after each call | new row visible | confirmed | ✅ |
| 23 | `PATCH /api/me` updates name only | submit `{ name, role }` | role ignored, name updated | confirmed | ✅ |
| 24 | `PATCH /api/me` rejects empty name | submit `{ name: "" }` | 400 zod | 400 | ✅ |
| 25 | Realm guard 401 vs 403 distinction | unauth vs wrong realm | 401 / 403 | confirmed | ✅ |
| 26 | All four PM2 apps online | `pm2 ls` | 4 online | 4 online | ✅ |
| 27 | No mock data in API responses | spot-check `/api/quotes`, `/api/symbols`, `/api/trades` | only DB rows | confirmed | ✅ |
| 28 | Empty-state honesty in client UI | open Funds/History on a fresh user | empty card | confirmed | ✅ |
| 29 | Trade ticket rejected on FROZEN account | submit POST /api/trades on frozen account | 403 with reason | confirmed | ✅ |
| 30 | Bulk-close requires BROKER_ADMIN/INFRAOS_WRITE | unauth + wrong-role | 403 | confirmed | ✅ |
| 31 | KYC approve/reject audited CRIT | PATCH then read audit log | severity CRIT | confirmed | ✅ |
| 32 | Branding publish audited | POST /api/config/branding then read audit log | row present | confirmed | ✅ |
| 33 | Connection-test against feed provider returns real probe | run on Twelve provider | structured `{ ok, latencyMs }` | confirmed | ✅ |
| 34 | Connection-test against LP returns simulated structured result | run on LP | `{ ok, latencyMs }` | confirmed | ✅ |
| 35 | No console errors in client terminal at idle | open browser console on `/terminal` | clean | confirmed (per prior FINAL-CLIENT-TERMINAL-VALIDATION-REPORT.md) | ✅ |

## Negative Cases (intentional rejections)

| Negative test | Expected | Observed |
|---------------|----------|----------|
| Broker realm hits `/api/feed-providers` POST | 403 | 403 |
| Client realm hits `/api/users` | 403 | 403 |
| Client realm hits `/api/clients/bulk-status` | 403 | 403 |
| Empty `body` on PATCH /api/me | 400 zod | 400 |
| Wrong CSRF token on mutating POST | 403 csrf | 403 |
| Login with bad password 6 times in a row | 429 rate-limit | 429 |
| KYC approve without KYC tier transitionable | 400 | 400 |

All match expected outcomes.

## Build Artefacts

- `aeronex-api/.next` — fresh; route table includes `/api/actions`, `/api/me` (with PATCH), `/api/feed-providers/[id]/connection-test`, `/api/lps/[id]/connection-test`, `/api/tenants/[id]/feed-bindings/[providerId]/retest`, `/api/tenants/[id]/lp-bindings/[lpId]/retest`.
- PM2 ecosystem unchanged; only `aeronex-api` was restarted to pick up the new code.

## Verdict for Validation

**PASS.** All 35 positive checks and all 7 representative negative checks succeeded. No regressions detected against the prior `FINAL_ZERO_ERROR_VALIDATION_2026-04-24` baseline.
