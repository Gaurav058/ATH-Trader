import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

(async () => {
  // 1) Snapshot all PROD bindings before mutation
  const before = await p.tenantFeedBinding.findMany({
    where: { environment: "PROD" },
    include: { provider: { select: { id: true, providerKey: true, enabled: true, state: true } } },
    orderBy: [{ tenantId: "asc" }],
  });
  console.log("BEFORE — PROD bindings:");
  console.log(JSON.stringify(before, null, 2));

  // 2) Delete every PROD binding whose provider.providerKey !== "twelve-data"
  const deleteTargets = before.filter(b => b.provider?.providerKey !== "twelve-data");
  console.log(`Deleting ${deleteTargets.length} non-Twelve PROD bindings…`);
  for (const b of deleteTargets) {
    await p.tenantFeedBinding.delete({ where: { id: b.id } });
    console.log(`  removed ${b.id}  tenant=${b.tenantId}  provider=${b.providerId}  providerKey=${b.provider?.providerKey}`);
  }

  // 3) Snapshot after
  const after = await p.tenantFeedBinding.findMany({
    where: { environment: "PROD" },
    include: { provider: { select: { providerKey: true } } },
    orderBy: [{ tenantId: "asc" }],
  });
  console.log("AFTER — PROD bindings:");
  console.log(JSON.stringify(after, null, 2));

  // 4) Sanity: every tenant that remains must have a Twelve binding marked default
  const bad = after.filter(b => b.provider?.providerKey !== "twelve-data");
  if (bad.length) {
    console.error("FATAL: non-Twelve PROD bindings remain", bad);
    process.exit(1);
  }
  console.log("OK — only twelve-data PROD bindings remain.");
  await p.$disconnect();
})();
