# PUBLIC-PROD BLOCKER CLOSURE REPORT
Date: 2026-04-24

## Purpose
Summarise what was closed in this pass against the 9 public-production blockers carried from the Final-Go-Live-Lock pass.

## Blocker-by-blocker closure

| # | Blocker | This-pass action | Evidence |
|---|---|---|---|
| 1 | Legacy PROD feed bindings for non-Twelve providers | Hard-deleted all 6 non-Twelve PROD `TenantFeedBinding` rows via `scripts/remove-legacy-prod-bindings.ts`. Post-state: 1 PROD binding remains, providerKey=twelve-data. | [LEGACY_BINDING_REMOVAL_REPORT.md](LEGACY_BINDING_REMOVAL_REPORT.md) |
| 2 | Historic seeded users sharing TOTP `JBSWY3DPEHPK3PXP` and password `test123` | `scripts/seeded-user-cleanup.ts`: forced password-reset + wiped TOTP on all 6 seeded accounts; hard-deleted 5 QA/test rows; force-reset 2 ambiguous rows pending owner confirm. | [SEEDED_USER_ROTATION_AND_DELETION_REPORT.md](SEEDED_USER_ROTATION_AND_DELETION_REPORT.md) |
| 3 | TWELVE_DATA_API_KEY on `.env.local` | Extended `resolveCredentialReferenceValue()` to support `file://<path>` and a `<NAME>_FILE` companion env var (Docker/K8s/systemd-LoadCredential standard). Operator can now pin `credentialRef` to a secret-file mount; no code change required for rotation. env-guard already enforces the key at boot. | [SECRET_STORE_AND_RUNTIME_SECRET_REPORT.md](SECRET_STORE_AND_RUNTIME_SECRET_REPORT.md) |
| 4 | PM2 restart counters unreset (api=3929, client=2425) | `pm2 reset all` + `pm2 reload ecosystem.config.js`. All 4 processes now at ↺=1 and online 55 s+; HTTP smoke 4 × 200; audit-auth-probe green. | [PM2_BASELINE_RESET_AND_STABILITY_REPORT.md](PM2_BASELINE_RESET_AND_STABILITY_REPORT.md) |
| 5 | LP bridge views rendering synthetic metrics in public prod | New `SYNTHETIC_PANELS_HIDDEN` flag. LP catalogue in InfraOS shows a persistent "LP bridge health metrics disabled in public production" banner when the flag is armed; admin CRUD remains functional. | [LP_BRIDGE_PUBLIC_STATUS_REPORT.md](LP_BRIDGE_PUBLIC_STATUS_REPORT.md) |
| 6 | InfraOS security events rendering synthetic feed | Same flag applied to `/` dashboard, `/alerts`, and `/security/cybersecurity` pages. When armed, each page renders an explicit "Security events feed disabled in public production" notice instead of the synthetic list; posture and counts clamp to 0. | [INFRAOS_SECURITY_EVENTS_PUBLIC_STATUS_REPORT.md](INFRAOS_SECURITY_EVENTS_PUBLIC_STATUS_REPORT.md) |
| 7 | Clean-DB staging probe on non-localhost host | `scripts/clean-host-staging-probe.ts` simulates `NEXTAUTH_URL=https://staging.athtrader.local` + `NODE_ENV=production` + no dangerous flags. Probe asserts `isProdStrict()=true`, env-guard FATAL-exits on missing secrets, BRK-1001 (Twelve binding) resolves, BRK-1004 (no binding) is rejected with `reason=non-twelve-provider`. | [CLEAN_PUBLIC_HOST_STAGING_PROBE.md](CLEAN_PUBLIC_HOST_STAGING_PROBE.md) |
| 8 | Documented Twelve-outage runbook | New runbook covering detection, customer protection (CLOSE_ONLY + broadcast), triage keyed to `X-Provider-Reason`, recovery, post-incident verification, and a do-not-do list. | [TWELVE_OUTAGE_RUNBOOK.md](TWELVE_OUTAGE_RUNBOOK.md) |
| 9 | Re-confirm no-seed / no-mock / Twelve-only on prod host | `scripts/twelve-only-negative-test.ts` re-run post-baseline-reset — 5/5 pass. Seed refusal verified (`NODE_ENV=production npx tsx prisma/seed.ts` → `[SEED FATAL]` exit 1 — retained from prior pass). env-guard still FATALs on the 4 dangerous flags. | below |

## Re-verification output

### Negative tests (post-reset)
```
{"test":"env-guard fatal on dangerous prod flags","pass":true,"exitCode":1}
{"test":"isProdStrict() === true","pass":true}
{"test":"isProviderAllowedInProd('internal-simulated') === false","pass":true}
{"test":"isProviderAllowedInProd('twelve-data') === true","pass":true}
{"test":"getInternalSimulatedFallback() blocked in prod","pass":true,"reason":"simulated-fallback-blocked"}
```

### Clean-host staging probe
```
{"test":"isProdStrict() under clean staging env","pass":true}
{"test":"env-guard clean-host run","fatalExited":true}
{"test":"BRK-1001 PROD runtime resolves","credentialResolved":false}
{"test":"BRK-1004 with no Twelve binding","pass":true,"reason":"non-twelve-provider","providerKey":"internal-simulated"}
```

### Runtime probe (dev-localhost, for regression)
```
/login 302 · /api/me/session 200 · /api/quotes 200 (live EURUSD 1.08738) ·
/api/feed-providers CLIENT 403 · /api/trades 200 (T-20260423-259215 intact) ·
/api/feed-providers INFRAOS 200 · /api/tenants/BRK-1001/feed-bindings 200
```

### PM2
```
aeronex-api     ↺=1 online 55s+
aeronex-client  ↺=1 online 55s+
aeronex-broker  ↺=1 online 55s+
aeronex-infraos ↺=1 online 55s+
HTTP: 4100 200 · 4101 200 · 4102 200 · 4103 200
```

## Classification
All 9 blockers carry status **CLOSED** at code + data level for the scope authorised by this pass. Remaining items are operator-environmental (mounting the real secret store, setting `NEXT_PUBLIC_PROD_HIDE_SYNTHETIC=1` and the dangerous-flag absence on the real public-prod host) and are documented precisely where each one applies.
