/**
 * One-shot Prisma migration: writes the canonical-to-Twelve-Data symbol map
 * into FeedProvider("FP-TWELVE").runtimeConfig.symbolAliases.
 *
 * Why this exists
 * ───────────────
 * The provider adapter (twelve-data.ts → canonicalToTwelveSymbol) auto-slashes
 * 6-character codes (`EURUSD` → `EUR/USD`), which works for most FX pairs but
 * fails for commodities and crypto whose Twelve Data symbol does NOT follow
 * the 3-3 split:
 *
 *   • Gold:   canonical XAUUSD → Twelve Data wants XAU/USD
 *   • Silver: canonical XAGUSD → XAG/USD
 *   • WTI:    canonical WTI    → Twelve Data wants WTI/USD (its commodity
 *             feed; "USOIL" is the synonym some screens use)
 *   • Brent:  canonical BRENT  → BRENT/USD
 *   • BTC:    canonical BTCUSD → BTC/USD
 *   • ETH:    canonical ETHUSD → ETH/USD
 *
 * Without explicit aliases, WTI shows up as bare `WTI` and Twelve Data returns
 * "symbol not found". Gate-4 Market Watch showed XAUUSD live but WTI broken;
 * this script closes the gap.
 *
 * Also sets:
 *   • runtimeConfig.maxHz = 1
 *       Basic tier upstream is minute-aligned; polling faster than 1Hz only
 *       burns credits. Stream route can read this to clamp client requests.
 *   • runtimeConfig.probeSymbol = "EUR/USD"
 *       Already the default in code, but pinning explicitly for clarity.
 *
 * Idempotent for symbol aliases; resets maxHz and probeSymbol to target
 * values on every run. Merges symbol aliases with existing runtimeConfig
 * (does NOT clobber staleAfterMs or other fields). Re-runs are safe.
 *
 * Usage:
 *   npx tsx scripts/set-fp-twelve-symbol-aliases.ts          # apply
 *   npx tsx scripts/set-fp-twelve-symbol-aliases.ts --check  # dry-run
 */
import { PrismaClient, Prisma } from "@prisma/client";

const PROVIDER_ID = "FP-TWELVE";
const CHECK_ONLY = process.argv.includes("--check");

const TARGET_ALIASES: Record<string, string> = {
  // Precious metals
  XAUUSD: "XAU/USD",
  XAGUSD: "XAG/USD",
  // Energy
  WTI: "WTI/USD",
  USOIL: "WTI/USD",
  BRENT: "BRENT/USD",
  UKOIL: "BRENT/USD",
  // Crypto majors
  BTCUSD: "BTC/USD",
  ETHUSD: "ETH/USD",
  XRPUSD: "XRP/USD",
  LTCUSD: "LTC/USD",
  // Indices (a few common ones)
  SPX500: "SPX",
  US30: "DJI",
  NAS100: "IXIC",
};

const TARGET_MAX_HZ = 1;
const TARGET_PROBE_SYMBOL = "EUR/USD";

const prisma = new PrismaClient();

function log(obj: Record<string, unknown>) {
  console.log(JSON.stringify(obj));
}

function mergeAliases(existing: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (existing && typeof existing === "object" && !Array.isArray(existing)) {
    for (const [k, v] of Object.entries(existing as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) out[k.toUpperCase()] = v.trim();
    }
  }
  // Target overrides existing — we own the canonical mapping.
  for (const [k, v] of Object.entries(TARGET_ALIASES)) {
    out[k.toUpperCase()] = v;
  }
  return out;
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
  log({ level: "info", op: "before", id: existing.id, runtimeConfig: current });

  const nextAliases = mergeAliases(current.symbolAliases);
  const next: Record<string, unknown> = {
    ...current,
    symbolAliases: nextAliases,
    maxHz: TARGET_MAX_HZ,
    probeSymbol: TARGET_PROBE_SYMBOL,
  };

  // Compare to detect noop.
  const same = JSON.stringify(current.symbolAliases ?? {}) === JSON.stringify(nextAliases)
    && current.maxHz === TARGET_MAX_HZ
    && current.probeSymbol === TARGET_PROBE_SYMBOL;

  if (same) {
    log({ level: "info", op: "noop", reason: "symbolAliases + maxHz + probeSymbol already match target" });
    return;
  }

  if (CHECK_ONLY) {
    log({ level: "info", op: "check", wouldBe: next });
    return;
  }

  await prisma.$transaction(async (tx) => {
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
    aliasCount: Object.keys(nextAliases).length,
    maxHz: TARGET_MAX_HZ,
    probeSymbol: TARGET_PROBE_SYMBOL,
  });
}

main()
  .catch((err) => {
    console.error("set-fp-twelve-symbol-aliases failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
