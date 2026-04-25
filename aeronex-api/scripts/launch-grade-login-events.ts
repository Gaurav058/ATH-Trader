import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
(async () => {
  const ev = await prisma.loginEvent.findMany({ orderBy: { createdAt: "desc" }, take: 10 });
  console.log(JSON.stringify(ev, null, 2));
  await prisma.$disconnect();
})();
