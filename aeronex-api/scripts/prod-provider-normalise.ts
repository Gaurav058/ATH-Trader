/**
 * One-shot normalisation: enable FP-TD1 (Twelve Data) so that BRK-1001's
 * existing default PROD binding resolves successfully under the Twelve-only
 * hard lock.
 *
 * Also backfills providerKey="internal-simulated" on any legacy seed provider
 * (FP-001..FP-005) whose providerKey is null, so audit trails reveal exactly
 * which rows would be rejected by strict production.
 *
 * This does NOT remove any existing bindings — operators must clean those up
 * via InfraOS. See HISTORIC_SEED_USER_CLEANUP_LIST.md for the full worklist.
 */
import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();

(async () => {
  const td = await p.feedProvider.update({
    where: { id: "FP-TD1" },
    data: { enabled: true, state: "RUNNING" },
  });
  console.log("Enabled Twelve Data provider:", { id: td.id, providerKey: td.providerKey, enabled: td.enabled, state: td.state });

  const legacy = await p.feedProvider.updateMany({
    where: { providerKey: null },
    data: { providerKey: "internal-simulated" },
  });
  console.log("Backfilled providerKey on legacy providers:", legacy);

  await p.$disconnect();
})();
