import { prisma } from "../src/lib/prisma";

async function main() {
  const u = await prisma.user.findMany({
    where: { realm: "BROKER" },
    select: { email: true, role: true, tenantId: true, mustChangePassword: true, twoFactorEnabled: true, name: true },
  });
  console.log(JSON.stringify(u, null, 2));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
