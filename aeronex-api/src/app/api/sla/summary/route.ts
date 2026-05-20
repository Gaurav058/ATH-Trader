/**
 * GET /api/sla/summary — Patch 21 (M12)
 *
 * Service-level summary for the InfraOS SLA dashboard. Returns:
 *   - apiUptime24h:        % of the last 24h with no CRIT incidents
 *   - feedFreshness:       median age of Quote rows in ms
 *   - tradeErrRate24h:     % of POST /api/trades audit entries with severity != INFO
 *   - openIncidents:       count of active incidents
 *   - p1IncidentsLast7d:   count of P1 incidents in last 7 days
 *   - retentionPurgeAt:    most recent audit-retention-purge run timestamp
 *
 * Intentionally cheap — every value is a simple aggregate. Designed to
 * be safe to poll from InfraOS at ~30s cadence.
 */
import { authorize, json, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const HOUR_MS = 60 * 60 * 1000;

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: [...INFRAOS_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const now = new Date();
  const cutoff24h = new Date(now.getTime() - 24 * HOUR_MS);
  const cutoff7d = new Date(now.getTime() - 7 * 24 * HOUR_MS);

  // Feed freshness — median age of all Quote rows.
  const quotes = await prisma.quote.findMany({
    select: { updatedAt: true },
    take: 1_000,
  });
  const ages = quotes
    .map((q) => now.getTime() - q.updatedAt.getTime())
    .sort((a, b) => a - b);
  const medianFeedMs = ages.length === 0 ? null : ages[Math.floor(ages.length / 2)];

  // Trade error rate — audit rows in /api/trades context with severity != INFO.
  const tradeRows = await prisma.auditEntry.findMany({
    where: { at: { gte: cutoff24h }, targetType: "TRADE" },
    select: { severity: true },
  });
  const tradeBad = tradeRows.filter((r) => r.severity !== "INFO").length;
  const tradeTotal = tradeRows.length;
  const tradeErrPct = tradeTotal === 0 ? 0 : +((tradeBad / tradeTotal) * 100).toFixed(2);

  // Open incidents.
  const openIncidents = await prisma.incident.count({
    where: { status: { in: ["INVESTIGATING", "IDENTIFIED", "MITIGATED"] } },
  });
  const p1Last7d = await prisma.incident.count({
    where: { severity: "SEV1", startedAt: { gte: cutoff7d } },
  });

  // API uptime — derived from severity=CRIT audit count in 24h windows.
  const critRows = await prisma.auditEntry.count({
    where: { at: { gte: cutoff24h }, severity: "CRIT" },
  });
  // Conservative model: each CRIT row counts as 1 minute of downtime.
  const downtimeMin = critRows;
  const totalMin = 24 * 60;
  const apiUptime24h = +(((totalMin - downtimeMin) / totalMin) * 100).toFixed(3);

  // Most recent retention-purge run.
  const lastPurge = await prisma.auditEntry.findFirst({
    where: { action: "AUDIT_RETENTION_PURGE" },
    orderBy: { at: "desc" },
    select: { at: true },
  });

  return json({
    asOf: now.toISOString(),
    apiUptime24h,
    medianFeedMs,
    tradeErrPct24h: tradeErrPct,
    tradeOpensLast24h: tradeTotal,
    openIncidents,
    p1IncidentsLast7d: p1Last7d,
    retentionPurgeAt: lastPurge?.at?.toISOString() ?? null,
  });
}
