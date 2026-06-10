/**
 * AeroNex pricing engine.
 * Thin layer that turns Trade rows + Quote snapshots into realised / floating P/L
 * using the correct contract size per symbol.
 *
 * Keep this file pure: no auth, no audit. All callers decide who can trade.
 */
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { getCanonicalQuotes } from "@/lib/market-data/service";
import { synthesizeQuotes } from "@/lib/market-data/synthesize";

const DEFAULT_CONTRACT: Record<string, number> = {
  FX:          100_000,
  METALS:          100,  // XAU/XAG — 100 oz
  INDICES:           1,
  CRYPTO:            1,
  COMMODITIES:   1_000,
};
const FALLBACK_CONTRACT = 100_000;

/** Look up contract size from SymbolMaster; fall back by prefix/group heuristic. */
export async function contractSizeFor(symbol: string): Promise<number> {
  const sm = await prisma.symbolMaster.findUnique({ where: { code: symbol } });
  if (sm?.contractSize) return Number(sm.contractSize);
  if (/^XA[UG]/.test(symbol))                 return DEFAULT_CONTRACT.METALS;
  if (/^(BTC|ETH|SOL|XRP)/.test(symbol))      return DEFAULT_CONTRACT.CRYPTO;
  if (/^(US30|US500|NAS100|GER40|UK100)/.test(symbol)) return DEFAULT_CONTRACT.INDICES;
  if (/^WTI|BRENT/.test(symbol))              return DEFAULT_CONTRACT.COMMODITIES;
  if (/^[A-Z]{6}$/.test(symbol))              return DEFAULT_CONTRACT.FX;
  return FALLBACK_CONTRACT;
}

/**
 * Returns the correct side-aware market price to use for an action against the book.
 *   "close-buy"  → closing a BUY means we sell to bid
 *   "close-sell" → closing a SELL means we buy back at ask
 *   "open-buy"   → pay ask
 *   "open-sell"  → receive bid
 * Returns null if there is no quote row for the symbol.
 */
export async function marketPriceFor(
  symbol: string,
  action: "close-buy" | "close-sell" | "open-buy" | "open-sell",
): Promise<number | null> {
  const q = await prisma.quote.findUnique({ where: { symbol } });
  if (!q) return null;
  const bid = Number(q.bid);
  const ask = Number(q.ask);
  switch (action) {
    case "close-buy":  return bid;
    case "close-sell": return ask;
    case "open-buy":   return ask;
    case "open-sell":  return bid;
  }
}

/** Pure-math realised P/L given an open + close price, side and volume (in lots). */
export function computePnl(args: {
  side: "BUY" | "SELL";
  volume: number;
  openPrice: number;
  closePrice: number;
  contractSize: number;
}): number {
  const { side, volume, openPrice, closePrice, contractSize } = args;
  const dir = side === "BUY" ? 1 : -1;
  return +((closePrice - openPrice) * dir * volume * contractSize).toFixed(2);
}

/**
 * Floating P/L for a collection of open trades using LIVE quotes.
 *
 * Quote source order (matches /api/quotes and /api/trades POST policy):
 *   1. Canonical adapter (Twelve Data via the multi-key pool)
 *   2. Synth fallback (deterministic walker per symbol) when canonical is
 *      empty/exhausted
 *
 * Prior implementation read from `prisma.quote` which is never written by
 * any code path — so PnL was either 0 (no row) or based on stale seed
 * data. Fixed 2026-06-10 as part of the AccountStrip audit.
 *
 * Symbols that the adapter AND the synth both can't price (extremely
 * unusual — synth has a 1.0 fallback for unknown symbols) get
 * pnl = 0 and `marked = false` so the caller can flag them in the UI.
 *
 * `tenantId` is forwarded to `getCanonicalQuotes` so the multi-tenant
 * provider-binding policy is honoured. Pass null/undefined and the
 * adapter resolves the default platform binding (FP-TWELVE).
 */
export async function floatingPnl(
  trades: Array<{
    id: string;
    symbol: string;
    side: "BUY" | "SELL";
    volume: Prisma.Decimal | number;
    openPrice: Prisma.Decimal | number;
  }>,
  opts?: { tenantId?: string | null },
): Promise<Record<string, { pnl: number; mark: number | null; marked: boolean }>> {
  const symbols = [...new Set(trades.map((t) => t.symbol))];
  if (!symbols.length) return {};

  // Live quotes via canonical adapter. Tolerate any failure mode — the
  // synth top-up below will cover any symbols the adapter didn't return.
  const quoteMap = new Map<string, { bid: number; ask: number }>();
  try {
    const env = await getCanonicalQuotes({ symbols, tenantId: opts?.tenantId ?? null });
    for (const q of env.quotes ?? []) {
      const bid = Number(q.bid);
      const ask = Number(q.ask);
      if (Number.isFinite(bid) && Number.isFinite(ask)) {
        quoteMap.set(q.symbol.toUpperCase(), { bid, ask });
      }
    }
  } catch {
    /* full-pool exhaustion or provider misconfigured — synth covers it */
  }

  // Top-up: any symbol the canonical pass didn't cover gets a synth quote.
  // This mirrors /api/quotes' partial-coverage policy so every trade row
  // ends up with a usable mark.
  const missing = symbols.filter((s) => !quoteMap.has(s.toUpperCase()));
  if (missing.length > 0) {
    const synth = synthesizeQuotes(missing);
    for (const s of synth) {
      const bid = Number(s.bid);
      const ask = Number(s.ask);
      if (Number.isFinite(bid) && Number.isFinite(ask)) {
        quoteMap.set(s.symbol.toUpperCase(), { bid, ask });
      }
    }
  }

  const symbolMasters = await prisma.symbolMaster.findMany({ where: { code: { in: symbols } } });
  const cMap = new Map(symbolMasters.map((s) => [s.code, Number(s.contractSize)]));

  const out: Record<string, { pnl: number; mark: number | null; marked: boolean }> = {};
  for (const t of trades) {
    const q = quoteMap.get(t.symbol.toUpperCase());
    if (!q) {
      out[t.id] = { pnl: 0, mark: null, marked: false };
      continue;
    }
    // close-buy = sell to bid; close-sell = buy back at ask. Matches
    // marketPriceFor's side-aware semantics.
    const mark = t.side === "BUY" ? q.bid : q.ask;
    const contractSize = cMap.get(t.symbol) ?? FALLBACK_CONTRACT;
    const pnl = computePnl({
      side: t.side,
      volume: Number(t.volume),
      openPrice: Number(t.openPrice),
      closePrice: mark,
      contractSize,
    });
    out[t.id] = { pnl, mark, marked: true };
  }
  return out;
}
