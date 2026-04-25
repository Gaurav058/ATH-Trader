# FINAL GTM LOCK DECISION — 2026-04-25

## DECISION: CONDITIONAL GO for v1.0.0-gtm

Conditional on the v1.1 deferred items being scheduled within 30 days of launch
and the operational gates below being executed in the launch week.

## Conditions (must complete in launch week)

- [ ] First production backup taken and verified loadable
- [ ] On-call rotation populated for at least 4 weeks ahead
- [ ] External uptime monitor pointing at all 4 service health probes
- [ ] First scheduled CI run green on `main`
- [ ] Tenant comms drafted for any planned maintenance windows

## Hard blockers (none currently active)

If any of the following changes between report date and launch, lock must be
re-evaluated:

1. `npm test` regresses below 46/46 in `aeronex-api`
2. Either portal (`aeronex-broker-terminal` / `aeronex-infraos` / `aeronex-client-terminal`)
   stops building cleanly
3. The 2FA triple-gate is loosened or short-circuited
4. The `mock-data.ts` files reappear in source

## Deferred to v1.1 (acknowledged, not blockers)

See [../docs/release/v1.1-roadmap.md](../docs/release/v1.1-roadmap.md):

- ZAP / pen-test
- k6 load test
- Lighthouse PWA
- Backup-restore drill
- Cosign image signing
- OTel traces

## Rollback Plan

If a SEV-1 surfaces in launch week:

1. PM2 rollback of all four services to the previous tagged release.
2. Apply DB rollback migration (the trader-agreement migration is **additive,
   nullable** — leaving the columns in place after rollback is safe).
3. Tenant comms via InfraOS Notices.
4. Post-mortem within 48h.

## Sign-off

| Role | Name | Date | Decision |
| --- | --- | --- | --- |
| Engineering | (auto-prepared) | 2026-04-25 | CONDITIONAL GO |
| Operations | _pending human review_ | — | — |
| Security   | _pending human review_ | — | — |
| Business   | _pending human review_ | — | — |
