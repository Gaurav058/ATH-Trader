# Incident Response Runbook

## Severity Ladder

| Level | Definition | Page on-call? |
| --- | --- | --- |
| SEV-1 | Trading halted, money at risk, data loss | Yes, immediately |
| SEV-2 | Major feature down (login, orders, quotes) | Yes |
| SEV-3 | Degraded performance, partial outage | Business hours |
| SEV-4 | Cosmetic, single-tenant affected | Next business day |

## First 5 Minutes

1. Acknowledge in #ops-incidents channel.
2. Open an incident doc (timestamped).
3. Run health probes:
   ```powershell
   Invoke-RestMethod http://localhost:4103/api/health
   pm2 status
   pm2 logs --lines 100
   ```
4. Identify blast radius (single tenant vs all tenants).
5. Decide: mitigate (rollback) vs. patch-forward.

## Communication

- Internal: post status updates every 15 minutes in #ops-incidents.
- External (tenants): use InfraOS → Notices to broadcast.

## Common Mitigations

| Symptom | Mitigation |
| --- | --- |
| Login broken on one portal | `pm2 restart aeronex-<portal>` |
| Quotes stale | Check upstream provider; restart `aeronex-api`. |
| Margin engine misfiring | Disable `autoLiquidate` per-tenant via InfraOS. |
| DB connection storm | Reduce PM2 instances; investigate long-running query in `pg_stat_activity`. |

## Post-Incident

1. Write post-mortem within 48h (template in `docs/runbooks/postmortem-template.md`).
2. File follow-up tickets for action items.
3. Review in next ops weekly.
