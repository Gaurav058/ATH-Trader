/**
 * One-shot migration: rebinds tenant BRK-1001 (Toyota) from the legacy
 * FP-TWELVEDATA FeedProvider row to the canonical FP-TWELVE row.
 *
 * Why: FP-TWELVEDATA has credentialRef=null in prod (see
 * inspect-feed-providers.ts output 2026-05-26), so the runtime cannot
 * authenticate to Twelve Data for any quote/OHLC/symbol request on BRK-1001.
 * FP-TWELVE has the correct credentialRef and is the canonical row going
 * forward.
 *
 * What this script does (all inside a single transaction):
 *   1. Validates FP-TWELVE exists, has providerKey=twelve-data, has a
 *      non-null credentialRef.
 *   2. Disables BRK-1001's existing FP-TWELVEDATA binding (isActive=false,
 *      isDefault=false, disabledReason set).
 *   3. Upserts BRK-1001's FP-TWELVE binding (isActive=true, isDefault=true).
 *
 * What this script does NOT do:
 *   - Does NOT delete FP-TWELVEDATA. The FeedProvider row stays in the DB
 *     so audit / historical references survive. It just has no active
 *     tenant binding.
 *   - Does NOT touch BRK-QA-001 or any other tenant.
 *   - Does NOT modify credentials, env vars, or the Twelve Data API key.
 *
 * Output is line-delimited JSON for easy capture into the deploy log.
 *
 * Idempotent: safe to run multiple times. Re-runs print the resulting
 * binding state without making redundant writes.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const TENANT_ID = "BRK-1001";
const OLD_PROVIDER_ID = "FP-TWELVEDATA";
const NEW_PROVIDER_ID = "FP-TWELVE";
const ENV = "PROD" as const;
const DISABLED_REASON = `migrated-to-${NEW_PROVIDER_ID}-2026-05-26`;

function log(obj: Record<string, unknown>) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...obj }));
}

async function main() {
  await prisma.$transaction(async (tx) => {
    // 1) Sanity-check the destination FeedProvider row.
    const newProvider = await tx.feedProvider.findUnique({
      where: { id: NEW_PROVIDER_ID },
    });
    if (!newProvider) {
      throw new Error(`${NEW_PROVIDER_ID} FeedProvider row not found. Cannot rebind.`);
    }
    if (newProvider.providerKey !== "twelve-data") {
      throw new Error(
        `${NEW_PROVIDER_ID}.providerKey is ${newProvider.providerKey}, expected 'twelve-data'.`,
      );
    }
    if (!newProvider.credentialRef) {
      throw new Error(`${NEW_PROVIDER_ID}.credentialRef is null. Cannot rebind to a credential-less row.`);
    }
    if (!newProvider.enabled) {
      throw new Error(`${NEW_PROVIDER_ID}.enabled is false. Cannot rebind to a disabled provider.`);
    }
    log({ level: "info", op: "preflight.ok", providerId: NEW_PROVIDER_ID });

    // 2) Disable the old FP-TWELVEDATA binding if present.
    const oldBinding = await tx.tenantFeedBinding.findUnique({
      where: {
        tenantId_providerId_environment: {
          tenantId: TENANT_ID,
          providerId: OLD_PROVIDER_ID,
          environment: ENV,
        },
      },
    });
    if (oldBinding) {
      await tx.tenantFeedBinding.update({
        where: {
          tenantId_providerId_environment: {
            tenantId: TENANT_ID,
            providerId: OLD_PROVIDER_ID,
            environment: ENV,
          },
        },
        data: {
          isActive: false,
          isDefault: false,
          disabledReason: DISABLED_REASON,
        },
      });
      log({
        level: "info",
        op: "old-binding.disabled",
        tenant: TENANT_ID,
        providerId: OLD_PROVIDER_ID,
        reason: DISABLED_REASON,
      });
    } else {
      log({ level: "info", op: "old-binding.absent", tenant: TENANT_ID, providerId: OLD_PROVIDER_ID });
    }

    // 3) Upsert the new FP-TWELVE binding as active + default.
    await tx.tenantFeedBinding.upsert({
      where: {
        tenantId_providerId_environment: {
          tenantId: TENANT_ID,
          providerId: NEW_PROVIDER_ID,
          environment: ENV,
        },
      },
      update: {
        isActive: true,
        isDefault: true,
        disabledReason: null,
      },
      create: {
        tenantId: TENANT_ID,
        providerId: NEW_PROVIDER_ID,
        environment: ENV,
        isActive: true,
        isDefault: true,
      },
    });
    log({ level: "info", op: "new-binding.upsert", tenant: TENANT_ID, providerId: NEW_PROVIDER_ID });
  });

  // 4) Print resulting bindings for verification (outside the transaction).
  const bindings = await prisma.tenantFeedBinding.findMany({
    where: { tenantId: TENANT_ID, environment: ENV },
    include: {
      provider: {
        select: {
          id: true,
          providerKey: true,
          credentialRef: true,
          enabled: true,
          state: true,
        },
      },
    },
    orderBy: { providerId: "asc" },
  });
  console.log(
    JSON.stringify(
      {
        level: "info",
        op: "summary",
        tenant: TENANT_ID,
        bindings,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error("rebind-brk1001-to-fp-twelve failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
