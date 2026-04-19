import { authorize, json, json400, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * POST /api/actions — Quick Actions Console endpoint.
 * Executes an admin action on a tenant and records an audit entry.
 */

const ActionBody = z.object({
  action: z.string(),
  tenantId: z.string(),
  reason: z.string().optional(),
});

// Map action IDs to tenant mutations
const ACTION_HANDLERS: Record<string, (tenantId: string, reason?: string) => Promise<{ message: string; patch?: Record<string, unknown> }>> = {
  "enable-tenant": async (tenantId) => ({
    message: `Tenant ${tenantId} enabled`,
    patch: { lifecycle: "LIVE" as const },
  }),
  "disable-tenant": async (tenantId) => ({
    message: `Tenant ${tenantId} disabled`,
    patch: { lifecycle: "SUSPENDED" as const },
  }),
  "maintenance": async (tenantId) => ({
    message: `Maintenance mode toggled for ${tenantId}`,
    patch: { lifecycle: "RESTRICTED" as const },
  }),
  "module-toggle": async (tenantId) => {
    const t = await prisma.tenant.findUnique({ where: { id: tenantId } });
    const newCount = (t?.modulesActive ?? 0) > 0 ? 0 : 12;
    return { message: `Modules ${newCount > 0 ? "enabled" : "disabled"} for ${tenantId}`, patch: { modulesActive: newCount } };
  },
  "invoice-retry": async (tenantId) => {
    const overdue = await prisma.invoice.findMany({ where: { tenantId, payment: { in: ["OVERDUE", "SUSPENSION_RISK"] } } });
    for (const inv of overdue) {
      await prisma.invoice.update({ where: { id: inv.id }, data: { payment: "DUE_SOON" } });
    }
    return { message: `${overdue.length} invoice(s) retried for ${tenantId}` };
  },
  "payment-reminder": async (tenantId) => ({
    message: `Payment reminder sent to ${tenantId}`,
  }),
  "onboarding-email": async (tenantId) => ({
    message: `Onboarding email re-sent to ${tenantId}`,
  }),
  "rotate-support": async (tenantId, reason) => {
    const engineers = ["R. Kaur", "M. Alvarez", "N. Osei", "L. Tan"];
    const t = await prisma.tenant.findUnique({ where: { id: tenantId } });
    const current = t?.supportEngineer ?? "";
    const next = engineers.find(e => e !== current) ?? engineers[0];
    return { message: `Support rotated: ${current} → ${next}`, patch: { supportEngineer: next } };
  },
  "resync": async (tenantId) => ({
    message: `Integration re-sync triggered for ${tenantId}`,
  }),
  "refresh-brand": async (tenantId) => ({
    message: `Branding assets refreshed for ${tenantId}`,
  }),
  "revalidate-domain": async (tenantId) => ({
    message: `Domain revalidated for ${tenantId}`,
  }),
  "activate-backup": async (tenantId) => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { feed: "FAILOVER_ACTIVE" } });
    return { message: `Backup feed activated for ${tenantId}` };
  },
  "suspend-billing": async (tenantId) => ({
    message: `Billing suspended for ${tenantId}`,
    patch: { payment: "SUSPENDED_BILLING" as const },
  }),
  "restore": async (tenantId) => ({
    message: `Tenant ${tenantId} restored from restricted`,
    patch: { lifecycle: "LIVE" as const, payment: "PAID" as const },
  }),
  "ack-incident": async (tenantId) => {
    const open = await prisma.incident.findMany({ where: { status: { not: "RESOLVED" } }, take: 1 });
    if (open.length) {
      await prisma.incident.update({ where: { id: open[0].id }, data: { status: "MITIGATED" } });
    }
    return { message: `Incident acknowledged${open.length ? ` (${open[0].id})` : ""}` };
  },
};

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const parsed = ActionBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { action, tenantId, reason } = parsed.data;
  const handler = ACTION_HANDLERS[action];
  if (!handler) return json400(`Unknown action: ${action}`);

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return json404(`Tenant ${tenantId} not found`);

  const result = await handler(tenantId, reason);

  // Apply tenant patch if provided
  if (result.patch) {
    await prisma.tenant.update({ where: { id: tenantId }, data: { ...result.patch, lastUpdatedBy: ctx.userId, lastActivity: new Date() } });
  }

  // Write audit entry
  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS Quick Action",
    role: ctx.role,
    action: `Quick action: ${action}${reason ? ` · reason: ${reason}` : ""}`,
    targetType: "TENANT",
    targetId: tenantId,
    tenantId,
    severity: ["disable-tenant", "suspend-billing", "activate-backup"].includes(action) ? "CRIT" : "INFO",
    payload: { action, reason, result: result.message },
  });

  return json({ ok: true, message: result.message });
}
