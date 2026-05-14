import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const cfg = await p.systemConfig.findMany({
    where: { key: { in: ["mt5_connector_enabled", "mt5_connector_prod_eligible", "bbook_execution_enabled", "data_reset_enabled"] } },
    select: { key: true, value: true },
    orderBy: { key: "asc" },
  });
  const ten = await p.tenant.findUnique({ where: { id: "ZRT-2001" }, select: { id: true, name: true, executionMode: true } });
  const users = await p.user.findMany({ where: { tenantId: "ZRT-2001" }, select: { email: true, role: true, mustChangePassword: true, twoFactorEnabled: true }, orderBy: { email: "asc" } });
  console.log(JSON.stringify({ systemConfig: cfg, tenant: ten, zerithUsers: users }, null, 2));
  await p.$disconnect();
})();
