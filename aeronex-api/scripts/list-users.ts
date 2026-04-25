import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const users = await p.user.findMany({
    select: { id: true, email: true, realm: true, role: true, tenantId: true, twoFactorEnabled: true, twoFactorEnrolledAt: true, mustChangePassword: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  console.log(JSON.stringify(users, null, 2));
  await p.$disconnect();
})();
