import { authorize, json, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { runProviderConnectionTest } from "@/lib/market-data/connection-test";

export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const { id } = await ctxParams.params;
  const provider = await prisma.feedProvider.findUnique({ where: { id }, select: { id: true, name: true, providerKey: true } });
  if (!provider) return json404("Feed provider not found");

  const result = await runProviderConnectionTest(id);

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `Feed provider connection test: ${provider.name} (${result.status})`,
    targetType: "FEED",
    targetId: id,
    severity: result.ok ? "INFO" : "WARN",
    payload: {
      providerKey: provider.providerKey,
      status: result.status,
      detail: result.detail,
      testedAt: result.testedAt,
    },
  });

  return json(result);
}