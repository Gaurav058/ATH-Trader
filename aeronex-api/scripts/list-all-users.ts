import { prisma } from "../src/lib/prisma";

async function main() {
  const users = await prisma.user.findMany({
    select: {
      email: true,
      name: true,
      realm: true,
      role: true,
      tenantId: true,
      mustChangePassword: true,
      twoFactorEnabled: true,
      createdAt: true,
    },
    orderBy: [{ realm: "asc" }, { email: "asc" }],
  });
  console.log(JSON.stringify(users, null, 2));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
