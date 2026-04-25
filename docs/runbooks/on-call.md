# On-Call Runbook

## Rotation

- Primary: 7-day shifts, Mon 09:00 UTC handover.
- Secondary: covers when primary is unreachable for >15 min.

## Tools

- PagerDuty (or chosen pager)
- pm2 access on production hosts
- read-only Postgres access via `psql`
- InfraOS portal (admin)

## Handover Checklist

- [ ] Open incidents acknowledged or transferred
- [ ] Pending deploys flagged
- [ ] Active maintenance windows documented
- [ ] Known degradations noted in `#ops` channel topic

## Daily Health Check

```powershell
pm2 status
Invoke-RestMethod http://localhost:4103/api/health
Invoke-RestMethod http://localhost:4100/   # broker
Invoke-RestMethod http://localhost:4101/   # client
Invoke-RestMethod http://localhost:4102/   # infraos
```

## Escalation

1. SEV-1: page secondary + engineering lead immediately.
2. SEV-2: page secondary if not resolved in 30 min.
3. SEV-3/4: handle in business hours.
