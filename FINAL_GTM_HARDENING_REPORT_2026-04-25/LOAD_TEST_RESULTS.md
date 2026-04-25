# LOAD TEST RESULTS — execution-pending

## Status: NOT EXECUTED for v1.0.0-gtm.

The k6 load-test plan exists in `docs/release/v1.1-roadmap.md`. The actual run
requires:

- a staging deployment isolated from production data
- a k6 (or equivalent) load generator host
- representative seed data at expected GTM volumes

None of these were available during the hardening pass. **No metrics are
fabricated here.** This document is a placeholder so the report pack remains
complete and honest about what was and was not done.

## Planned scenarios (for v1.1)

1. **Login storm** — 500 concurrent NextAuth credential POSTs over 60s.
2. **Quotes pump** — 100 RPS to `/api/quotes/*` for 5 min.
3. **Order burst** — 50 concurrent users placing 1 order each in a 30s window.
4. **Reports** — 20 concurrent CSV exports.

## Acceptance thresholds (to define in v1.1)

| Metric | Target |
| --- | --- |
| p95 login latency | < 800 ms |
| p95 quote read | < 200 ms |
| p95 order place | < 1500 ms |
| Error rate | < 0.5% |
