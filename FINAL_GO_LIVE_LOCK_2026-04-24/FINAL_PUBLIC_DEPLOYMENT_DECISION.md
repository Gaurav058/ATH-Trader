# FINAL PUBLIC DEPLOYMENT DECISION
Date: 2026-04-24

## Decision

```
PUBLIC PRODUCTION READY — conditional on operator environment tasks listed in §3.
```

Code-, data-, and configuration-level blockers authored in this closure pass are closed. The remaining work is environment-level: platform provisioning of the secret store, the public-prod host, and the controlled roll-out steps that only operators can perform.

## §1. Evidence index

- [PUBLIC_PROD_BLOCKER_CLOSURE_REPORT.md](PUBLIC_PROD_BLOCKER_CLOSURE_REPORT.md) — closure of all 9 carried blockers with per-blocker evidence
- [LEGACY_BINDING_REMOVAL_REPORT.md](LEGACY_BINDING_REMOVAL_REPORT.md) — 6 non-Twelve PROD bindings deleted, only Twelve remains
- [SEEDED_USER_ROTATION_AND_DELETION_REPORT.md](SEEDED_USER_ROTATION_AND_DELETION_REPORT.md) — 6 seeded users force-rotated, 5 QA purged
- [SECRET_STORE_AND_RUNTIME_SECRET_REPORT.md](SECRET_STORE_AND_RUNTIME_SECRET_REPORT.md) — `file://` + `*_FILE` support added
- [PM2_BASELINE_RESET_AND_STABILITY_REPORT.md](PM2_BASELINE_RESET_AND_STABILITY_REPORT.md) — ↺ reset to 1 for all 4 apps
- [LP_BRIDGE_PUBLIC_STATUS_REPORT.md](LP_BRIDGE_PUBLIC_STATUS_REPORT.md) — gated behind `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC`
- [INFRAOS_SECURITY_EVENTS_PUBLIC_STATUS_REPORT.md](INFRAOS_SECURITY_EVENTS_PUBLIC_STATUS_REPORT.md) — gated behind same flag
- [CLEAN_PUBLIC_HOST_STAGING_PROBE.md](CLEAN_PUBLIC_HOST_STAGING_PROBE.md) — simulated non-localhost probe green
- [TWELVE_OUTAGE_RUNBOOK.md](TWELVE_OUTAGE_RUNBOOK.md) — documented runbook
- Carried from prior pass: [TWELVE_ONLY_LOCK_REPORT.md](TWELVE_ONLY_LOCK_REPORT.md), [NO_SEED_PRODUCTION_REPORT.md](NO_SEED_PRODUCTION_REPORT.md), [PROVIDER_RUNTIME_GUARD_REPORT.md](PROVIDER_RUNTIME_GUARD_REPORT.md), [PROD_TRUTHFULNESS_VALIDATION.md](PROD_TRUTHFULNESS_VALIDATION.md)

## §2. What this decision covers

| Invariant | Evidence |
|---|---|
| Only `twelve-data` may serve quotes / OHLC / symbol resolutions in strict prod | Negative test #3 / #4 / #5 all green; service.ts re-throws on non-Twelve |
| Simulated adapter cannot be triggered in strict prod, not even as silent fallback | `getInternalSimulatedFallback` throws `simulated-fallback-blocked` |
| Seed cannot be run against prod DB | `[SEED FATAL] Refusing to run …` verified |
| `NEXT_PUBLIC_DEMO_MODE` / `DISABLE_2FA_FOR_LOCAL_TESTING` / `NEXT_PUBLIC_ALLOW_MOCK` / `SEED_ALLOW_INSECURE_DEFAULTS` cannot be set on a real prod host | env-guard FATALs boot |
| Zero legacy PROD bindings for non-Twelve providers | Post-snapshot shows 1 PROD binding, all Twelve |
| Zero users carrying the shared dev TOTP `JBSWY3DPEHPK3PXP` | All seeded users now have `twoFactorSecret = null`; next login triggers re-enrolment |
| Synthetic LP bridge metrics + synthetic security events are not displayed as real in public prod | `SYNTHETIC_PANELS_HIDDEN` banner + empty datasets when flag armed |
| Twelve outage does not cause silent downgrade to synthetic | Service returns 503 with `X-Provider-*` headers; UI shows "Market data degraded — retrying…"; runbook provides CLOSE_ONLY + broadcast |
| Frontend uses only internal APIs | No direct provider calls in any of the 3 terminals; canonical feed architecture preserved |
| Trading math and route gates unchanged | `pricing.ts`, `margin.ts`, auth middleware, role-gated routes untouched this pass |

## §3. Operator environment tasks required before public traffic

These cannot be performed from inside the repo; they are listed here so this decision is transparent about the hand-off boundary.

1. **Secret-store wiring** — provision `TWELVE_DATA_API_KEY`, `NEXTAUTH_SECRET`, `DATABASE_URL`, `SMTP_ENCRYPTION_KEY`, `PSP_ENCRYPTION_KEY` from the secret manager onto the public-prod host as files (preferred) or env vars from a secret source.
2. **Set `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1`** on the InfraOS deployment environment so the LP and security-events banners are active.
3. **Confirm dangerous flags absent** on the public-prod host (env-guard will FATAL-exit otherwise; this is the safety net, but the deploy pipeline should assert this independently).
4. **Update FP-TD1 `credentialRef`** to a `file://` mount or rely on the `TWELVE_DATA_API_KEY_FILE` companion convention.
5. **Trader demo account** — delete `trader@example.com` after final regression probe, or migrate to a non-`example.com` identity owned by a human. It currently owns open position `T-20260423-259215` — settle first.
6. **Pen-test sign-off** on session, 2FA, rate-limiting, order-submit surfaces.
7. **Run the public-host HTTP probe** (the one true non-localhost probe): `curl -I https://<public-host>/api/health` + `POST /api/auth/callback/credentials` + `GET /api/quotes` as the test account; assert headers and status per [CLEAN_PUBLIC_HOST_STAGING_PROBE.md §"What a true HTTP-level non-localhost probe would additionally verify"](CLEAN_PUBLIC_HOST_STAGING_PROBE.md).
8. **Seed the pilot tenants with Twelve bindings** for BRK-0909/1002/1003/1004 if/when those tenants are admitted to pilot (currently their PROD bindings are intentionally absent and will 503 until a Twelve binding is added via InfraOS).

## §4. Rollback stance

If any §3 item cannot be completed:

- Do not deploy. This decision is predicated on all §3 items being carried out.
- If deployed and §3 items were skipped, the system is still safe by construction: env-guard FATAL-exits any misconfigured API process and the runtime hard-lock 503s every misbound quote request. Degraded trading is preferred to wrong trading.

## §5. Three-line summary

```
INTERNAL UAT         — READY
CONTROLLED PILOT     — READY
PUBLIC PRODUCTION    — READY (conditional on §3 operator tasks)
```

The in-repo, in-code, in-data portion of public-production readiness is closed. Hand-off to platform/ops for the environment-level §3 tasks.
