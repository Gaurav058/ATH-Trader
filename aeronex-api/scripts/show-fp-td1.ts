import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const r = await p.feedProvider.findUnique({ where: { id: "FP-TD1" } });
  console.log(JSON.stringify(r, null, 2));
  await p.$disconnect();
})();
