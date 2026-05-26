/**
 * Read-only diagnostic — surfaces the BRK-1001 (Toyota) BROKER_ADMIN and
 * TRADER user records so the operator can re-enroll their TOTP secrets into
 * an authenticator app.
 *
 * Output includes email, twoFactorEnabled flag, and twoFactorSecret (base32).
 * Run-once, then close terminal. Do not commit the output anywhere.
 *
 * Does not write to the database.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    where: {
      tenantId: "BRK-1001",
      realm: { in: ["BROKER", "CLIENT"] },
    },
    select: {
      id: true,
      email: true,
      name: true,
      realm: true,
      role: true,
      tenantId: true,
      twoFactorEnabled: true,
      twoFactorSecret: true,
      twoFactorEnrolledAt: true,
      lastLoginAt: true,
      createdAt: true,
    },
    orderBy: [{ realm: "asc" }, { createdAt: "asc" }],
  });

  if (!users.length) {
    console.error(JSON.stringify({ level: "warn", msg: "No BROKER or CLIENT users found for BRK-1001" }));
    process.exit(1);
  }

  console.log(JSON.stringify(users, null, 2));
}

main()
  .catch((err) => {
    console.error("show-brk1001-users failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
