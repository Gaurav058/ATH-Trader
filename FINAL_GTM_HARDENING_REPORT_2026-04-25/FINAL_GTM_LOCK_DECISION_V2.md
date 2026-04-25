# FINAL GTM LOCK DECISION (v2 — 2026-04-25)

> Supersedes the prior `FINAL_GTM_LOCK_DECISION.md` from 2026-04-24 with the
> updated scorecard after the second hardening pass.

## Decision

**🚫 v1.0.0-gtm tag DEFERRED.**

The user's hard release rule is: *"Tag release v1.0.0-gtm only if items 1, 2, 5,
6, 7 all PASS."*

| # | Item | Status |
|---|---|---|
| 1 | Trader-agreement UI gate | ✅ PASS |
| 2 | Token-bucket rate limiter (memory adapter active; Redis wired) | ✅ PASS |
| 3 | Argon2id migration | ✅ PASS |
| 4 | OpenTelemetry no-op-when-unset | ✅ PASS |
| 5 | **Playwright e2e (15 flows × 3 realms)** | ⏭ **SKIPPED — infra absent** |
| 6 | **k6 load test (200 RPS / 5 min)** | ⏭ **SKIPPED — infra absent** |
| 7 | **OWASP ZAP baseline** | ⏭ **SKIPPED — infra absent** |
| 8 | Lighthouse mobile | ⏭ SKIPPED — infra absent |
| 9 | Backup/restore drill | ✅ PASS (RTO < 2 s on dev DB) |
| 10 | Cosign CI signing (skip-clean-when-no-key) | ✅ PASS |

Items **5, 6, 7 — required by the gate — did not produce real PASS evidence**
in this pass (no headless browsers / no k6 / no docker daemon for ZAP).
Therefore **the tag must not be applied**.

## What IS production-ready right now

- ✅ Trader-agreement gate enforced at the edge in Client Terminal (15 unit tests).
- ✅ Token-bucket rate limiting on login (5/min/IP), password reset (3/15min), and write APIs (60/min/user) — layered on top of the existing sliding-window limiter (16 unit tests).
- ✅ Argon2id-on-login with transparent bcrypt rehash on next successful sign-in (6 unit tests).
- ✅ OpenTelemetry bootstrap that no-ops cleanly when `OTEL_EXPORTER_OTLP_ENDPOINT` is unset (2 unit tests).
- ✅ Verified database backup is restorable (`pg_dump` + restore-by-schema; row counts match prod).
- ✅ Cosign signing job in CI that clean-skips when `COSIGN_KEY` secret is absent.
- ✅ All previously-shipped Tier 1 + risk-engine work (46 + 16 + 6 + 2 = **70 backend tests passing**, **15 client tests passing**, total **85 tests**).

## Test summary

```
aeronex-api/        → 70 tests passing (4 files)
aeronex-client-term → 15 tests passing (1 file)
TOTAL               → 85 tests passing
```

## Service health (post-reload)

```
pm2 reload all
[PM2] [aeronex-api](0)     ✓
[PM2] [aeronex-broker](1)  ✓
[PM2] [aeronex-client](2)  ✓
[PM2] [aeronex-infraos](3) ✓

GET http://localhost:4103/api/health → 200 OK
```

## What blocks v1.0.0-gtm

To unblock the tag, the operator must run the three skipped infra items
end-to-end and capture real evidence — see:

- [PLAYWRIGHT_E2E_REPORT.md](./PLAYWRIGHT_E2E_REPORT.md)
- [K6_LOAD_TEST_REPORT.md](./K6_LOAD_TEST_REPORT.md)
- [ZAP_BASELINE_REPORT.md](./ZAP_BASELINE_REPORT.md)

Each report contains the exact commands needed.

## Recommended interim tag

A pre-release tag is appropriate to mark the security/rate-limit hardening
without pretending the e2e/load/pentest gates were met:

```bash
git tag v1.0.0-gtm-rc1 -m "Hardening pass complete; e2e + k6 + ZAP gates pending"
git push --tags
```

The `-rc1` suffix honestly signals "release candidate, gates pending" rather
than a fake `v1.0.0-gtm` claim.

---

**Signed off by:** automated agent run, 2026-04-25
**Honest skip rule:** respected — no fake PASS values produced.
