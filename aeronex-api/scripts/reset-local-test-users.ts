import { prisma } from "../src/lib/prisma";
import bcrypt from "bcryptjs";

const resets: Array<{ email: string; password: string }> = [
  { email: "trader@example.com", password: "ChangeMe-Trader-99!" },
  { email: "jhon@example.com", password: "ChangeMe-Jhon-99!" },
  { email: "raj@gmail.com", password: "ChangeMe-Raj-99!" },
  { email: "admin@halcyonfx.com", password: "ChangeMe-BrokerAdmin-99!" },
  { email: "manager@halcyonfx.com", password: "ChangeMe-BrokerMgr-99!" },
  { email: "admin@aeronex.io", password: "ChangeMe-InfraAdmin-99!" },
  { email: "security@aeronex.io", password: "ChangeMe-Security-99!" },
  { email: "support@aeronex.io", password: "ChangeMe-Support-99!" },
];

async function main() {
  const results: Array<Record<string, unknown>> = [];
  for (const { email, password } of resets) {
    const passwordHash = await bcrypt.hash(password, 10);
    try {
      const u = await prisma.user.update({
        where: { email },
        data: {
          passwordHash,
          // Localhost test users: keep mustChangePassword = false so the
          // browser change-password flow never mutates the seed hash out
          // from under the tester. This is a LOCAL DEV convenience only;
          // prod users are created through onboarding and still force a
          // password change on first login.
          mustChangePassword: false,
          twoFactorEnabled: false,
          twoFactorSecret: null,
        },
        select: { email: true, realm: true, role: true, tenantId: true, mustChangePassword: true, twoFactorEnabled: true },
      });
      results.push({ ok: true, ...u });
    } catch (e) {
      results.push({ ok: false, email, error: (e as Error).message });
    }
  }
  console.log(JSON.stringify(results, null, 2));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
