import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const rows = await p.tenantFeedBinding.findMany({
    where: { environment: "PROD" },
    include: { provider: { select: { id: true, providerKey: true, enabled: true, state: true } } },
  });
  console.log(JSON.stringify(rows.map((b) => ({
    tenant: b.tenantId,
    provider: b.providerId,
    providerKey: b.provider?.providerKey,
    enabled: b.provider?.enabled,
    state: b.provider?.state,
    isDefault: b.isDefault,
  })), null, 2));
  await p.$disconnect();
})();
