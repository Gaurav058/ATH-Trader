import { prisma } from "@/lib/prisma";
import type { Environment } from "@prisma/client";

export async function resolveTenantFeedBinding(args: { tenantId: string; environment?: Environment }) {
  const environment = args.environment ?? "PROD";

  const exactDefault = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: args.tenantId, environment, isDefault: true },
    include: { provider: true },
    orderBy: { createdAt: "desc" },
  });
  if (exactDefault) return exactDefault;

  const exactAny = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: args.tenantId, environment },
    include: { provider: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  if (exactAny) return exactAny;

  return prisma.feedProvider.findFirst({
    where: { enabled: true, state: { in: ["RUNNING", "DEGRADED", "UNKNOWN"] } },
    orderBy: [{ mode: "asc" }, { name: "asc" }],
  });
}