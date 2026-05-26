/**
 * One-shot Prisma migration: sets FeedProvider("FP-TWELVE").runtimeConfig.staleAfterMs
 * to 90_000 (90 seconds).
 *
 * Why 90s and not the code default of 15s:
 *   Twelve Data's basic tier returns last_quote_at minute-aligned (rounded
 *   down to the minute boundary). That means at any moment the freshest
 *   timestamp the API reports is up to 60s old; OHLC time_series bars are
 *   1-2 min old by definition (latest CLOSED bar). With staleAfterMs=15_000,
 *   freshness=evaluateFreshness flags every quote past the 15s mark of the
 *   minute as "stale" and past 30s as "expired", which is the symptom that
 *   blocked Gate 3.
 *
 * With staleAfterMs=90_000:
 *   - 0-90s old   → fresh
 *   - 90-180s old → stale
 *   - >180s old   → expired
 *   This covers basic-tier minute-aligned data + normal network jitter.
 *
 * Safe to re-run: it asserts the row exists and merges runtimeConfig rather
 * than clobbering. If staleAfterMs is already 90_000 it logs noop and exits 0.
 *
 * Dry-run: pass --check to see what would change without writing.
 *
 * Future: when the Twelve Data plan is upgraded to Grow (sub-minute tick
 * resolution + websocket), drop this back to 15_000 or 30_000.
 *
 * Usage:
 *   npx tsx scripts/set-fp-twelve-stale-after-ms.ts          # apply
 *   npx tsx scripts/set-fp-twelve-stale-after-ms.ts --check  # dry-run
 */
import { PrismaClient, Prisma } from "@prisma/client";

const PROVIDER_ID = "FP-TWELVE";
const TARGET_STALE_AFTER_MS = 90_000;
const CHECK_ONLY = process.argv.includes("--check");

const prisma = new PrismaClient();

function log(obj: Record<string, unknown>) {
  console.log(JSON.stringify(obj));
}

async function main() {
  const existing = await prisma.feedProvider.findUnique({
    where: { id: PROVIDER_ID },
    select: { id: true, providerKey: true, runtimeConfig: true, enabled: true },
  });

  if (!existing) {
    log({ level: "fatal", op: "abort", reason: `FeedProvider("${PROVIDER_ID}") not found` });
    process.exit(2);
  }

  const current = (existing.runtimeConfig ?? {}) as Record<string, unknown>;
  const currentValue =
    typeof current.staleAfterMs === "number" ? (current.staleAfterMs as number) : null;

  log({ level: "info", op: "before", id: existing.id, runtimeConfig: current });

  if (currentValue === TARGET_STALE_AFTER_MS) {
    log({
      level: "info",
      op: "noop",
      reason: `staleAfterMs already ${TARGET_STALE_AFTER_MS}`,
    });
    return;
  }

  if (CHECK_ONLY) {
    const wouldBe = { ...current, staleAfterMs: TARGET_STALE_AFTER_MS };
    log({ level: "info", op: "check", wouldBe });
    return;
  }

  await prisma.$transaction(async (tx) => {
    const next = { ...current, staleAfterMs: TARGET_STALE_AFTER_MS };
    const updated = await tx.feedProvider.update({
      where: { id: PROVIDER_ID },
      data: { runtimeConfig: next as Prisma.InputJsonValue },
      select: { id: true, runtimeConfig: true },
    });
    log({ level: "info", op: "after", id: updated.id, runtimeConfig: updated.runtimeConfig });
  });

  log({
    level: "info",
    op: "applied",
    previousStaleAfterMs: currentValue,
    nextStaleAfterMs: TARGET_STALE_AFTER_MS,
  });
}

main()
  .catch((err) => {
    console.error("set-fp-twelve-stale-after-ms failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
