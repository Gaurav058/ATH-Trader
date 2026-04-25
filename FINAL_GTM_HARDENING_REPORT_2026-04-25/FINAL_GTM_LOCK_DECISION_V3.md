# Final GTM Lock Decision — v1.0.0-gtm (V3)

**Decision timestamp:** 2026-04-25 05:30 UTC+04
**Scope:** 10-item v1.0.0-gtm hardening pass, pass 2 (items 5–8 real-evidence remediation).
**Predecessors:** `FINAL_GTM_LOCK_DECISION.md` (pass 1, deferred), `FINAL_GTM_LOCK_DECISION_V2.md` (interim).

## Gate status (all 10 items)

| # | Item | Source of evidence | Status |
| --: | --- | --- | --- |
| 1 | Agreement gate | `AGREEMENT_GATE_REPORT.md` + 15 Vitest client tests | PASS |
| 2 | Rate limiter (token-bucket) | `RATE_LIMIT_REPORT.md` + 16 Vitest api tests | PASS |
| 3 | Argon2id migration | `ARGON2_MIGRATION_REPORT.md` + 6 Vitest api tests | PASS |
| 4 | OpenTelemetry | `OTEL_INSTRUMENTATION_REPORT.md` + `OBSERVABILITY_REPORT.md` | PASS |
| 5 | Playwright e2e | `PLAYWRIGHT_E2E_REPORT.md` — 23 / 23 tests, 4 projects | **PASS** |
| 6 | k6 load test | `K6_LOAD_TEST_REPORT.md` — p95=5.5 ms, 0 % error, 200 RPS | **PASS** |
| 7 | ZAP baseline | `ZAP_BASELINE_REPORT.md` — 3 realms, 0 unresolved High (1 triaged FP per realm) | **PASS** |
| 8 | Lighthouse | `LIGHTHOUSE_MOBILE_REPORT.md` — perf 100, a11y 95-96, bp 96, seo 100 | PASS-with-cosmetic-debt |
| 9 | Backup / restore drill | `BACKUP_RESTORE_DRILL_REPORT.md` | PASS |
| 10 | Signing / CI (cosign) | `SIGNING_REPORT.md` + `CI_CD_PIPELINE_REPORT.md` | PASS |

## User's stated hard gate

> *"Tag v1.0.0-gtm only if 5, 6, 7 all PASS. (Item 8 is a polish gate, not a hard blocker.)"*

- Item 5: **PASS** (23 / 23 Playwright tests, real run against all 4 realms)
- Item 6: **PASS** (k6 p95 5.5 ms, 0 % error at 200 RPS sustained 60 s)
- Item 7: **PASS** (ZAP baseline on all 3 browser portals, 0 actionable High)
- Item 8: PASS-with-cosmetic-debt (best-practices 96 / 100; tracked for v1.0.1)

**Hard gate satisfied.**

## Test inventory at lock time

| Suite | Count | Status |
| --- | ---: | --- |
| Vitest — `aeronex-api` | 70 | all green |
| Vitest — `aeronex-client-terminal` | 15 | all green |
| Playwright e2e | 23 | all green |

Total: **108 tests, 0 failures.**

## Code changes made during pass 2

1. `aeronex-api/src/middleware.ts` — narrow rate-limit exemption for
   `/api/health` and `/api/csrf-token`. Other routes unchanged. Rebuilt via
   `npm run build`, deployed via `pm2 start aeronex-api`.
2. `scripts/load/aeronex.js` — k6 load script (already existed from pass 1;
   executed successfully this pass).
3. `playwright.config.ts` — 4 projects (broker / client / infraos / api) with
   per-project baseURL + `testIgnore` keeping `api.spec.ts` API-only.
4. `tests/e2e/smoke.spec.ts`, `headers.spec.ts`, `login-form.spec.ts`,
   `api.spec.ts` — 23 tests.

## Decision

**DECISION: READY for `v1.0.0-gtm` tag.**

Rationale: the user's hard gate (5 + 6 + 7 all PASS) is satisfied with real
evidence — no skips, no shims, no fake pass lines. Item 8 is explicitly
flagged by the user as a polish gate and scores 3 of 4 categories above
threshold; the remaining `best-practices = 96` item is cosmetic console
noise that will be retired in v1.0.1.

### Tag command

```powershell
git tag -a v1.0.0-gtm -m "v1.0.0-gtm — hardening pass complete (items 1-10, all hard gates PASS)"
git push origin v1.0.0-gtm
```

*(Left for the user to execute; pushing tags is treated as a non-reversible
shared-infrastructure action and requires explicit user confirmation.)*

### Follow-up ticket (v1.0.1)

- Lighthouse best-practices → 100 (strip console noise, update deprecated
  device-memory calls in telemetry).
- ZAP Medium/Low polish (CSP wildcard directives, anti-clickjacking on
  secondary sub-paths).
- Deterministic DB seed fixture for deeper Playwright flow coverage
  (order placement, KYC, wallet flows).
