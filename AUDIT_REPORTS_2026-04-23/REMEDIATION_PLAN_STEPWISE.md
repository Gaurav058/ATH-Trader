# REMEDIATION PLAN STEPWISE

## Priority 0 (Immediate Release Blockers, 24-48h)

1) Secret and credential emergency rotation
- Rotate TWELVE_DATA_API_KEY and any leaked/visible environment secrets.
- Remove fixed shared seed TOTP secret usage from all non-test environments.
- Invalidate default seed credential pathways in deployed environments.

2) Production mock kill-switch
- Disable mock-data fallback in production runtime for client, broker, and infraos.
- Enforce hard error states instead of silent mock substitutions.

3) Deployment gate
- Set explicit NO-GO gate until P0 items are complete and validated.

## Priority 1 (Core Integrity, 2-5 days)

1) Auth and seed hardening
- Separate dev/test seed data from production bootstrap.
- Enforce unique per-user TOTP enrollment and no shared secrets.
- Verify 2FA bypass flags cannot be active in production hosts.

2) Route-policy test matrix
- Add automated realm/role/tenant tests for critical APIs.
- Include negative authorization cases in CI.

3) Fallback observability
- Emit structured events when canonical provider falls back to internal simulated data.
- Raise operator-visible alerts on fallback activation.

## Priority 2 (Operational Reliability, 1-2 weeks)

1) Restart churn root-cause elimination
- Investigate PM2 restart storms and implement fixes.
- Add SLOs and error budgets for each service.

2) Monitoring and alerting baseline
- Add service-level health dashboards for API, terminals, market-data adapters.
- Alert on auth failure spikes, provider degradation, and quote staleness.

3) Runbooks
- Publish incident runbooks for provider failover, auth degradation, and partial outage modes.

## Priority 3 (Trading/Risk Accuracy Hardening, 1-2 weeks)

1) Contract-size governance
- Require SymbolMaster contractSize for every tradable symbol.

2) Close-path fallback policy
- Restrict openPrice fallback for close operations in production.

3) Golden math tests
- Add deterministic unit/integration tests for pnl/margin/liquidation paths.

## Priority 4 (Pre-Go-Live Validation)

1) Realm journey suites
- End-to-end journeys for INFRAOS, BROKER, CLIENT with realistic data.

2) Data-source provenance
- Surface external vs simulated feed status in user-visible and operator-visible layers.

3) Readiness re-score
- Re-run this full audit and require >=75% weighted score with no critical red modules.

## Priority 5 (Post-Go-Live Guardrails)

1) Continuous compliance checks
- Daily route-policy and secret-exposure scans.

2) Drift detection
- Detect and alert when production starts using seed/mock artifacts.

3) Quarterly control-plane exercises
- Failover drills and auth incident tabletop exercises.
