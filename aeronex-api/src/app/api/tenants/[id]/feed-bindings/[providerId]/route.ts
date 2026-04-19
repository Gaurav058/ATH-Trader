import { authorize, json, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

export async function DELETE(req: Request, ctxParams: { params: Promise<{ id: string; providerId: string }> }) {
  const { id, providerId } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const existing = await prisma.tenantFeedBinding.findUnique({
    where: { tenantId_providerId: { tenantId: id, providerId } },
  });
  if (!existing) return json404("Binding not found");
  await prisma.tenantFeedBinding.delete({ where: { id: existing.id } });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Feed binding removed: ${providerId} from ${id}`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "WARN",
  });
  return json({ ok: true });
}
