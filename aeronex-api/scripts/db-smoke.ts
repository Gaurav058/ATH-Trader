import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const t = await p.tenant.count();
  const u = await p.user.count();
  const ub = await p.user.groupBy({ by: ["realm"], _count: { _all: true } });
  const tnt = await p.tenant.findFirst({ where: { id: "ZRT-2001" } });
  const fb = await p.tenantFeedBinding.count({ where: { tenantId: "ZRT-2001" } });
  const lb = await p.tenantLPBinding.count({ where: { tenantId: "ZRT-2001" } });
  console.log(JSON.stringify({ tenants: t, users: u, byRealm: ub, zerith: tnt?.name, feedBindings: fb, lpBindings: lb }, null, 2));
  await p.$disconnect();
})();
