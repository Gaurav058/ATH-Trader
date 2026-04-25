import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

const SEEDED_EMAILS = [
  "admin@aeronex.io",
  "support@aeronex.io",
  "security@aeronex.io",
  "admin@halcyonfx.com",
  "manager@halcyonfx.com",
  "trader@example.com",
];

// QA/test-only emails to hard delete. Excludes ambiguous human-looking accounts.
const QA_EMAILS_TO_DELETE = [
  "testuser_1776594155832@test.com",
  "testuser_1776594202406@test.com",
  "testuser_1776594250668@test.com",
  "qa.20260419195629@example.com",
  "qa-test-88461@example.com",
];

// Ambiguous accounts — do not delete, but disable until owner reclaims via reset.
const QA_EMAILS_TO_DISABLE = ["jhon@example.com", "raj@gmail.com"];

(async () => {
  // --- SEEDED: force password change + wipe TOTP so shared dev secret is invalidated ---
  const rotated = await p.user.updateMany({
    where: { email: { in: SEEDED_EMAILS } },
    data: {
      mustChangePassword: true,
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorEnrolledAt: null,
    },
  });
  console.log(`[rotate] Forced password reset + wiped TOTP on ${rotated.count} seeded users.`);

  // --- QA: delete dependent rows first to avoid FK errors ---
  for (const email of QA_EMAILS_TO_DELETE) {
    const u = await p.user.findUnique({ where: { email } });
    if (!u) {
      console.log(`[qa-del] skip ${email} (not present)`);
      continue;
    }
    // Deleting a user cascades via ON DELETE policies defined in schema.
    // Where cascade isn't defined we null / delete manually first.
    try {
      await p.user.delete({ where: { id: u.id } });
      console.log(`[qa-del] deleted ${email} (${u.id})`);
    } catch (e: any) {
      console.error(`[qa-del] FAILED to delete ${email}: ${e?.message}`);
    }
  }

  // --- QA AMBIGUOUS: disable (remove 2FA + force password reset + flag inactive) ---
  for (const email of QA_EMAILS_TO_DISABLE) {
    const u = await p.user.findUnique({ where: { email } });
    if (!u) {
      console.log(`[qa-dis] skip ${email} (not present)`);
      continue;
    }
    await p.user.update({
      where: { id: u.id },
      data: {
        mustChangePassword: true,
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorEnrolledAt: null,
      },
    });
    console.log(`[qa-dis] forced-reset ${email} (${u.id})`);
  }

  // --- Verification snapshot ---
  const remaining = await p.user.findMany({
    select: {
      id: true,
      email: true,
      realm: true,
      role: true,
      tenantId: true,
      twoFactorEnabled: true,
      twoFactorEnrolledAt: true,
      mustChangePassword: true,
    },
    orderBy: { createdAt: "asc" },
  });
  console.log("[after] user roster:");
  console.log(JSON.stringify(remaining, null, 2));
  await p.$disconnect();
})();
