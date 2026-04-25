import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
(async () => {
  const binds = await prisma.tenantFeedBinding.findMany({ include: { provider: true } });
  console.log(JSON.stringify(binds, null, 2));
  const fps = await prisma.feedProvider.findMany();
  console.log("Providers:", JSON.stringify(fps, null, 2));
  await prisma.$disconnect();
})();
