# AeroNex Launch Runbook Index

These are the live runbooks for the AeroNex multi-tenant broker platform.
Operators on-call should pin this folder. Each runbook is self-contained and
follows the structure: **Symptom → Detect → Mitigate → Rollback → Postmortem**.

| # | File | Scenario | Severity |
|---|------|----------|----------|
| 1 | [01_db_restore.md](./01_db_restore.md)         | Neon Postgres corruption / accidental drop | SEV1 |
| 2 | [02_deposit_stuck.md](./02_deposit_stuck.md)   | Client deposit stuck in PENDING / SETTLING | SEV2 |
| 3 | [03_sse_storm.md](./03_sse_storm.md)           | SSE / quote stream connection storm        | SEV2 |
| 4 | [04_margin_misfire.md](./04_margin_misfire.md) | Margin call / stop-out fired wrongly       | SEV1 |
| 5 | [05_kyc_stuck.md](./05_kyc_stuck.md)           | KYC provider webhook stuck / failed        | SEV3 |
| 6 | [06_login_outage.md](./06_login_outage.md)     | Login failing for many users               | SEV1 |

## Conventions

- **Severity ladder**
  - **SEV1** = trading halted, money at risk, or auth fully down. Wake the founder.
  - **SEV2** = degraded but tradeable, or single-tenant impact. Stay on-call.
  - **SEV3** = visible to a few users, no money at risk.
- **Comms channel** = `#aeronex-incidents` (Slack) + status page (`status.aeronex.com`).
- **Postmortem template** = `WEEK2_LAUNCH_2026-05-13/POSTMORTEM_TEMPLATE.md`
  (create one after every SEV1 within 48h, every SEV2 within 5 business days).
- **Tenant scoping** — most issues are per-tenant. Always confirm which broker(s)
  are affected before broad rollbacks. The subdomain → tenant resolver lives at
  `aeronex-api/src/lib/subdomain-tenant.ts`.

## Standing references

- API base URL (prod):    `https://api.aeronex.com`
- DB:                     Neon (project `aeronex-prod`) — separate read-only branch `prod-readonly`
- Background jobs:        Railway service `aeronex-api`
- Rate-limit store:       Upstash Redis (region `eu-west-1`)
- Error reporting:        Sentry project `aeronex`
- Logs:                   Railway log stream (forward to Logflare/Better Stack)

## Quick triage commands

```bash
# Last 100 errors across all services
curl -s "$LOG_URL?limit=100&level=error" | jq

# Confirm middleware rate limiter health
curl -s https://api.aeronex.com/api/health | jq

# Tenant feed/LP binding state
DATABASE_URL=$READ_ONLY_DB_URL npx ts-node aeronex-api/scripts/list-prod-bindings.ts
```
