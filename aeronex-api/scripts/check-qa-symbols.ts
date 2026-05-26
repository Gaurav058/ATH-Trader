/**
 * Read-only diagnostic — checks that the four headline symbols required for
 * the QA cutover (EURUSD, GBPUSD, XAUUSD, BTCUSD) are present in SymbolMaster,
 * are status=ACTIVE, and have lot bounds set so POST /api/trades does not
 * reject orders against them.
 *
 * Output is JSON for easy capture into the deploy log. Exit code 0 if all four
 * symbols are usable, exit 1 if any symbol is missing, suspended, or has
 * incomplete lot bounds.
 *
 * Does NOT write to the database. Safe to run repeatedly in prod.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const REQUIRED_SYMBOLS = ["EURUSD", "GBPUSD", "XAUUSD", "BTCUSD"];

async function main() {
  const rows = await prisma.symbolMaster.findMany({
    where: { code: { in: REQUIRED_SYMBOLS } },
    orderBy: { code: "asc" },
  });

  const found = new Map(rows.map((r) => [r.code, r]));
  const report = REQUIRED_SYMBOLS.map((code) => {
    const r = found.get(code);
    if (!r) {
      return { code, present: false };
    }
    return {
      code,
      present: true,
      status: r.status,
      group: r.group,
      digits: r.digits,
      pipSize: r.pipSize?.toString() ?? null,
      contractSize: r.contractSize,
      health: r.health,
      minLot: r.minLot?.toString() ?? null,
      maxLot: r.maxLot?.toString() ?? null,
      lotStep: r.lotStep?.toString() ?? null,
      tenantsMapped: r.tenantsMapped,
    };
  });

  console.log(JSON.stringify(report, null, 2));

  const problems = report.filter((row) => {
    if (!row.present) return true;
    if (row.status !== "ACTIVE") return true;
    // lot bounds are optional in schema (nullable), but for a clean prod
    // QA cutover we want them set so the trade gate is actually exercised.
    if (row.minLot === null || row.maxLot === null || row.lotStep === null) return true;
    return false;
  });

  if (problems.length) {
    console.error(
      JSON.stringify({
        level: "warn",
        msg: "Symbol coverage incomplete",
        problems: problems.map((p) => p.code),
      }),
    );
    process.exit(1);
  }
  console.log(JSON.stringify({ level: "info", msg: "All required symbols OK" }));
}

main()
  .catch((err) => {
    console.error("check-qa-symbols failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
