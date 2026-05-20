#!/usr/bin/env node
/**
 * R1 — Destructive: wipe every broker tenant and all tenant-scoped data.
 * ──────────────────────────────────────────────────────────────────────
 * Purpose: clean slate before the Phase R2 cross-broker-identity migration.
 * Run this ONCE, operator-supervised, against the target Postgres.
 *
 *   DATABASE_URL=postgres://... npx ts-node scripts/reset-all-brokers.ts --yes
 *
 * What it keeps:
 *   - All INFRAOS users (your superadmin login).
 *   - SubscriptionPlan, Feature, SymbolMaster catalogs.
 *   - FeedProvider / LiquidityProvider master rows (un-bound).
 *
 * What it deletes:
 *   - Every Tenant row → CASCADE handles dependent rows (User-with-tenantId,
 *     Client, Account, Trade, KycSubmission, AuditEntry, etc.).
 *   - Any broker/client User that survived due to nullable tenantId is also
 *     explicitly removed.
 *   - Any PasswordResetToken / TenantDeleteToken that no longer points at
 *     a valid user.
 *
 * The script REQUIRES the literal flag --yes. Without it, it exits 1 after
 * printing what it would do (dry-run).
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const yes = process.argv.includes("--yes");
  const prisma = new PrismaClient();

  // Pre-flight inventory
  const [tenants, brokerUsers, clientUsers, infraUsers, clients, accounts] =
    await Promise.all([
      prisma.tenant.count(),
      prisma.user.count({ where: { realm: "BROKER" } }),
      prisma.user.count({ where: { realm: "CLIENT" } }),
      prisma.user.count({ where: { realm: "INFRAOS" } }),
      prisma.client.count(),
      prisma.account.count(),
    ]);

  console.log("── pre-reset inventory ───────────────────────────────");
  console.log(`  Tenants:        ${tenants}`);
  console.log(`  Broker users:   ${brokerUsers}`);
  console.log(`  Client users:   ${clientUsers}`);
  console.log(`  InfraOS users:  ${infraUsers}   (← preserved)`);
  console.log(`  Clients (KYC):  ${clients}`);
  console.log(`  Accounts:       ${accounts}`);
  console.log("──────────────────────────────────────────────────────");

  if (!yes) {
    console.log("\nDRY RUN — pass --yes to actually delete.");
    await prisma.$disconnect();
    process.exit(1);
  }

  // Single transaction. Delete order respects FK dependencies even though
  // most relations are onDelete: Cascade — being explicit is cheaper than
  // trusting cascades on a 1000-row dataset.
  await prisma.$transaction(async (tx) => {
    // Tokens reference User; clear them first so user delete is free.
    await tx.passwordResetToken.deleteMany({});
    await tx.tenantDeleteToken.deleteMany({});

    // Drop every Tenant. CASCADE wipes all per-tenant rows (User where
    // tenantId is set, Client, Account, Trade, KycSubmission, AuditEntry,
    // LpBinding, FeedBinding, etc.). This is the big switch.
    const delTenants = await tx.tenant.deleteMany({});
    console.log(`  · tenants deleted:        ${delTenants.count}`);

    // Belt-and-braces: any broker/client user left with a stale null tenantId.
    const delOrphanUsers = await tx.user.deleteMany({
      where: { realm: { in: ["BROKER", "CLIENT"] } },
    });
    console.log(`  · orphan broker/client users deleted: ${delOrphanUsers.count}`);
  });

  // Post-state
  const [tAfter, bAfter, cAfter, iAfter] = await Promise.all([
    prisma.tenant.count(),
    prisma.user.count({ where: { realm: "BROKER" } }),
    prisma.user.count({ where: { realm: "CLIENT" } }),
    prisma.user.count({ where: { realm: "INFRAOS" } }),
  ]);
  console.log("── post-reset inventory ──────────────────────────────");
  console.log(`  Tenants:        ${tAfter}   (expect 0)`);
  console.log(`  Broker users:   ${bAfter}   (expect 0)`);
  console.log(`  Client users:   ${cAfter}   (expect 0)`);
  console.log(`  InfraOS users:  ${iAfter}   (expect ≥ 1 — your login)`);
  console.log("──────────────────────────────────────────────────────");

  await prisma.$disconnect();
  console.log("\n✔ R1 complete. You may now run R2 migration.");
}

main().catch(async (err) => {
  console.error("[reset-all-brokers] FAILED:", err);
  process.exit(2);
});
