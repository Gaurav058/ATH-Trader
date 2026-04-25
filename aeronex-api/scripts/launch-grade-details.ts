import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  const tenants = await prisma.tenant.findMany();
  const providers = await prisma.feedProvider.findMany();
  const bindings = await prisma.tenantFeedBinding.findMany();
  const symbols = await prisma.symbolMaster.findMany();
  const openTrades = await prisma.trade.findMany({ where: { closedAt: null } });
  const incidents = await prisma.incident.findMany();
  const lps = await prisma.liquidityProvider.findMany();
  const lpBindings = await prisma.tenantLPBinding.findMany();
  console.log(JSON.stringify({ tenants, providers, bindings, symbols, openTrades, incidents, lps, lpBindings }, null, 2));
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
