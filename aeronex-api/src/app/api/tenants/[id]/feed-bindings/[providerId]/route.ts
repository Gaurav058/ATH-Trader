import { authorize, json, json400, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { isProdStrict, TWELVE_ONLY_PROVIDER_KEY } from "@/lib/runtime-mode";

export async function DELETE(req: Request, ctxParams: { params: Promise<{ id: string; providerId: string }> }) {
  const { id, providerId } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const existing = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: id, providerId },
    include: { provider: { select: { providerKey: true } } },
  });
  if (!existing) return json404("Binding not found");

  // HARD LOCK: in strict production, refuse to delete the Twelve Data PROD binding
  // if it is the only PROD binding left — tenant would be stranded without a feed.
  if (isProdStrict() && existing.environment === "PROD" && existing.provider?.providerKey === TWELVE_ONLY_PROVIDER_KEY) {
    const remainingProd = await prisma.tenantFeedBinding.count({
      where: { tenantId: id, environment: "PROD", providerId: { not: providerId } },
    });
    if (remainingProd === 0) {
      return json400(`Production lock: refusing to delete the last PROD Twelve Data binding for tenant ${id}.`);
    }
  }

  await prisma.tenantFeedBinding.deleteMany({ where: { tenantId: id, providerId } });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Feed binding removed: ${providerId} from ${id}`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "WARN",
  });
  return json({ ok: true });
}
