/**
 * Read-only diagnostic — surfaces every FeedProvider row in prod, fully
 * expanded, so we can see exactly which rows have a credentialRef set and
 * which don't.
 *
 * Used to diagnose the "Credential reference is not configured for provider
 * twelve-data" error from the smoke test.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.feedProvider.findMany({
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      providerKey: true,
      credentialRef: true,
      enabled: true,
      mode: true,
      state: true,
      capabilityFlags: true,
      latencyMs: true,
      uptimePct: true,
      tickDelayMs: true,
      symbols: true,
      qualityScore: true,
    },
  });
  console.log(JSON.stringify(rows, null, 2));
}

main()
  .catch((err) => {
    console.error("inspect-feed-providers failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
