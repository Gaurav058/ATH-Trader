# OBSERVABILITY REPORT — 2026-04-25

## Status: PARTIAL — Wider observability work deferred to v1.1.

## What exists today

- PM2 per-process logs in `logs/` (rotated by PM2)
- `/api/health` endpoint returns process / DB ping status
- `AuditEntry` table — every admin / security mutation written with severity
- Per-portal middleware logs CSRF cookie distribution (debug mode)

## What is **NOT** wired (deferred — see v1.1 roadmap)

- OpenTelemetry traces (env slot exists in `src/lib/env.ts` for `OTEL_EXPORTER_OTLP_ENDPOINT`)
- Centralised log shipping (Loki / OpenSearch / Datadog)
- APM / RUM
- Synthetic uptime monitoring per portal
- SLO dashboards

## Recommendation

Before v1.0 launch, at minimum schedule:
1. External uptime check (e.g., UptimeRobot) hitting `/api/health` every 60s.
2. PagerDuty integration on PM2 process-down events.
3. Daily log archive copy to off-host storage (manual cron is acceptable for v1.0).
