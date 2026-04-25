# FINAL PUBLIC GO-LIVE READINESS
Date: 2026-04-24

## Scope
AERONEX / ATH TRADER — Client Terminal, Broker Terminal, InfraOS, API.
This document is the closing verdict after the Twelve-only hard lock, no-seed hard lock, prod-truthfulness, and validation phases.

## Evidence references
- [TWELVE_ONLY_LOCK_REPORT.md](TWELVE_ONLY_LOCK_REPORT.md)
- [NO_SEED_PRODUCTION_REPORT.md](NO_SEED_PRODUCTION_REPORT.md)
- [PROVIDER_RUNTIME_GUARD_REPORT.md](PROVIDER_RUNTIME_GUARD_REPORT.md)
- [PROD_TRUTHFULNESS_VALIDATION.md](PROD_TRUTHFULNESS_VALIDATION.md)
- [HISTORIC_SEED_USER_CLEANUP_LIST.md](HISTORIC_SEED_USER_CLEANUP_LIST.md)

## State at go-live decision point

### Code-level (in-repo, verified)
| Control | Status |
|---|---|
| Twelve-only runtime lock (service + runtime + route) | ✅ In place |
| Simulated fallback blocked in strict prod | ✅ In place |
| InfraOS control-plane locks (PATCH provider / POST binding / DELETE last Twelve binding) | ✅ In place |
| `env-guard` fatal flags (DEMO/2FA/MOCK/SEED_ALLOW) | ✅ In place |
| Missing `TWELVE_DATA_API_KEY` fatal in strict prod | ✅ In place |
| Prisma seed refuses prod DB | ✅ In place |
| Client Terminal degraded banner + retry | ✅ In place |
| Real trade, live Twelve price, 2FA login on current dev host | ✅ Observed |
| Negative tests (5/5) | ✅ Passing |
| `npx next build` × 4 apps | ✅ Green |

### Data-level (current DB)
| Item | Status |
|---|---|
| FP-TD1 (Twelve Data) enabled + RUNNING | ✅ Fixed this pass |
| Legacy FP-001..FP-005 `providerKey` backfilled to `internal-simulated` | ✅ Fixed this pass |
| BRK-1001 default PROD binding = FP-TD1 | ✅ |
| 6 other PROD bindings pointing at legacy internal-simulated providers (BRK-1001/1002/1003/1004/0909 → FP-001/002/005) | ⚠  Present — prod hard lock will 503 these tenants until operators remove them via InfraOS |
| 6 SEEDED users with shared TOTP secret `JBSWY3DPEHPK3PXP` + password `test123` | ⚠  Present — rotation runbook in cleanup list |
| 7 QA/TEST users | ⚠  Present — deletion runbook in cleanup list |

### Out-of-scope synthetic surfaces (operator-only, non-trading)
- LP bridge status panel in InfraOS
- Security-events feed in InfraOS

---

## Final decision

**INTERNAL UAT — READY**
Rationale: Full Twelve-data pipeline live, 2FA enforced, seed + mock + demo flags all fatal, real trade observed, negative tests green. Shared dev credentials remain but never leak outside the internal network when `NEXTAUTH_URL` is localhost.

**CONTROLLED PILOT — READY, conditional**
Conditions that MUST complete before pilot traffic is accepted:
1. Rotate all 6 SEEDED user passwords + reset TOTP (runbook in `HISTORIC_SEED_USER_CLEANUP_LIST.md`).
2. Delete the 7 QA/TEST users (or force-rotate the two human-looking ones: `jhon@example.com`, `raj@gmail.com`).
3. Remove the 6 legacy PROD feed-bindings pointing at FP-001 / FP-002 / FP-005 via InfraOS (the hard lock will 503 those tenants otherwise).
4. `TWELVE_DATA_API_KEY` loaded from a secret store (not `.env.local`) on the pilot host.
5. PM2 restart counters reset (cosmetic; current api=3929 / client=2425 reflects dev history).

**PUBLIC PRODUCTION — NOT READY**
Blocking items (in addition to all CONTROLLED PILOT conditions):
1. LP bridge panel must move from synthetic heartbeat to a real LP session, or be hidden/flagged as operator-demo.
2. InfraOS security events feed must be wired to the real audit pipeline, or be hidden/flagged.
3. `trader@example.com` demo account must be deleted or migrated to a non-example.com identity owned by a real human.
4. A clean-DB staging environment must re-run the full probe + negative-test suite with all dangerous flags unset and `NEXTAUTH_URL` set to the public host (not localhost) — proving the hard lock does not regress tenants whose bindings are already Twelve.
5. External pen-test sign-off on session, 2FA, rate-limiting, and order-submit surfaces.
6. Documented rollback procedure for a Twelve Data outage (currently the system 503s; operators need a signed-off runbook for tenant comms + position-freeze procedure).

---

## Three-line summary

```
INTERNAL UAT         — READY
CONTROLLED PILOT     — READY (5 conditions, listed above)
PUBLIC PRODUCTION    — NOT READY (6 conditions, listed above)
```
