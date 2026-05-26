/**
 * Populate per-symbol lot bounds (minLot / maxLot / lotStep) for the four
 * headline cutover symbols so the Patch 12 (M4) trade-volume gate is active
 * before any prod trade-execution testing.
 *
 * Idempotent: safe to run multiple times. Only updates the four named codes.
 * Never creates new SymbolMaster rows (relies on them already being present —
 * see check-qa-symbols.ts to verify).
 *
 * Defaults match standard retail broker envelopes:
 *   EURUSD / GBPUSD : 0.01 → 100.00, step 0.01   (FX micro to 100 std lots)
 *   XAUUSD          : 0.01 → 50.00,  step 0.01   (gold; smaller upper bound)
 *   BTCUSD          : 0.001 → 5.000, step 0.001  (crypto; sized smaller)
 *
 * If a row's lot bounds are already non-null, this script overwrites them
 * with the values above. To preserve operator-tuned values, edit the
 * RECORDS table here before re-running.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const RECORDS = [
  { code: "EURUSD", minLot: "0.01",  maxLot: "100.00", lotStep: "0.01"  },
  { code: "GBPUSD", minLot: "0.01",  maxLot: "100.00", lotStep: "0.01"  },
  { code: "XAUUSD", minLot: "0.01",  maxLot: "50.00",  lotStep: "0.01"  },
  { code: "BTCUSD", minLot: "0.001", maxLot: "5.000",  lotStep: "0.001" },
];

async function main() {
  for (const r of RECORDS) {
    const existing = await prisma.symbolMaster.findUnique({ where: { code: r.code } });
    if (!existing) {
      console.error(JSON.stringify({ level: "warn", op: "skip", code: r.code, reason: "row not found in SymbolMaster" }));
      continue;
    }
    const updated = await prisma.symbolMaster.update({
      where: { code: r.code },
      data: { minLot: r.minLot, maxLot: r.maxLot, lotStep: r.lotStep },
      select: { code: true, minLot: true, maxLot: true, lotStep: true, status: true, health: true },
    });
    console.log(JSON.stringify({
      level: "info",
      op: "update",
      code: updated.code,
      minLot: updated.minLot?.toString() ?? null,
      maxLot: updated.maxLot?.toString() ?? null,
      lotStep: updated.lotStep?.toString() ?? null,
      status: updated.status,
      health: updated.health,
    }));
  }
}

main()
  .catch((err) => {
    console.error("set-qa-symbol-lot-bounds failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
