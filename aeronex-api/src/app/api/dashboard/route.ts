import { authorize, json, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/dashboard — Aggregated stats for the InfraOS command-center.
 * Returns live counts from the database instead of hardcoded values.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const [
    totalTenants,
    liveTenants,
    restricted,
    suspended,
    overdueInvoices,
    openIncidents,
    recentAudit,
    recentIncidents,
    tenantList,
  ] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.count({ where: { lifecycle: "LIVE" } }),
    prisma.tenant.count({ where: { lifecycle: "RESTRICTED" } }),
    prisma.tenant.count({ where: { lifecycle: "SUSPENDED" } }),
    prisma.invoice.count({ where: { payment: { in: ["OVERDUE", "SUSPENDED_BILLING"] } } }),
    prisma.incident.count({ where: { status: { not: "RESOLVED" } } }),
    prisma.auditEntry.findMany({ orderBy: { at: "desc" }, take: 10 }),
    prisma.incident.findMany({ orderBy: { startedAt: "desc" }, take: 5 }),
    prisma.tenant.findMany({
      orderBy: { lastActivity: "desc" },
      take: 10,
    }),
  ]);

  return json({
    summary: {
      totalTenants,
      liveTenants,
      restricted: restricted + suspended,
      overduePayments: overdueInvoices,
      openIncidents,
      criticalAlerts: tenantList.reduce(
        (s, t) => s + (t.criticalAlerts ?? 0),
        0,
      ),
    },
    tenants: tenantList,
    incidents: recentIncidents,
    audit: recentAudit,
  });
}
