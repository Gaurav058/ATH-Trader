import { authorize, json, json400, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * POST /api/clients/bulk-status
 * Body: { ids: string[], status: "ACTIVE"|"FROZEN"|"CLOSED", reason?: string }
 * Batches client-status transitions. BROKER_ADMIN only.
 */
const Body = z.object({
  ids: z.array(z.string()).min(1).max(500),
  status: z.enum(["ACTIVE", "FROZEN", "CLOSED"]),
  reason: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER"],
    roles: [...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { ids, status, reason } = parsed.data;

  const res = await prisma.client.updateMany({
    where: { id: { in: ids }, tenantId: ctx.tenantId! },
    data: { status },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Bulk client ${status} · ${res.count} records${reason ? ` · ${reason}` : ""}`,
    targetType: "CLIENT", targetId: `bulk:${res.count}`,
    tenantId: ctx.tenantId!,
    severity: status === "ACTIVE" ? "WARN" : "CRIT",
  });

  return json({ updated: res.count, attempted: ids.length });
}
