/**
 * Create / refresh the FP-TWELVE FeedProvider row.
 *
 * Idempotent: safe to run multiple times. Used as the manual step that
 * matches qa-tenant-bootstrap.ts's expectation that the FP-TWELVE row
 * already exists in prod before tenant feed bindings can be created.
 *
 * Schema fields (per prisma/schema.prisma → model FeedProvider):
 *   - id              : "FP-TWELVE"
 *   - name            : "Twelve Data"
 *   - providerKey     : "twelve-data"           (matches TWELVE_ONLY_PROVIDER_KEY)
 *   - credentialRef   : "env:TWELVE_DATA_API_KEY"
 *   - enabled         : true
 *   - mode            : FeedMode.PRIMARY
 *   - state           : ServiceState.RUNNING
 *   - capabilityFlags : all true (quotes, ohlc, symbol lookup, health, streaming)
 *
 * Upsert semantics: only refreshes the contract fields the adapter relies on
 * (providerKey + capabilityFlags). Leaves credential* / runtimeConfig / state
 * alone so operator-applied changes survive a re-run.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.feedProvider.upsert({
    where: { id: "FP-TWELVE" },
    update: {
      providerKey: "twelve-data",
      capabilityFlags: {
        quotes: true,
        ohlc: true,
        symbolLookup: true,
        healthCheck: true,
        streaming: true,
      },
    },
    create: {
      id: "FP-TWELVE",
      name: "Twelve Data",
      providerKey: "twelve-data",
      credentialRef: "env:TWELVE_DATA_API_KEY",
      enabled: true,
      mode: "PRIMARY",
      state: "RUNNING",
      capabilityFlags: {
        quotes: true,
        ohlc: true,
        symbolLookup: true,
        healthCheck: true,
        streaming: true,
      },
      latencyMs: 0,
      uptimePct: 0,
      tickDelayMs: 0,
      symbols: 0,
      qualityScore: 0,
    },
  });

  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error("create-fp-twelve failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
