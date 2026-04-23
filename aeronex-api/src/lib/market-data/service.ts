import { ensureMarketDataRegistry, resolveConfiguredMarketDataRuntime, resolveMarketDataProviderKey } from "@/lib/market-data/runtime";
import type { CanonicalQuoteSnapshot, MarketDataInterval } from "@/lib/market-data/types";

export { ensureMarketDataRegistry, resolveMarketDataProviderKey } from "@/lib/market-data/runtime";

export async function getCanonicalQuotes(args: { symbols?: string[] | null; tenantId?: string | null }) {
  const { adapter, runtime } = await resolveConfiguredMarketDataRuntime({ tenantId: args.tenantId ?? null });
  return adapter.getLatestQuotes({ symbols: args.symbols, runtime });
}

export async function getCanonicalOHLC(args: { symbol: string; interval: MarketDataInterval; limit: number; tenantId?: string | null }) {
  const { adapter, runtime } = await resolveConfiguredMarketDataRuntime({ tenantId: args.tenantId ?? null });
  return adapter.getOHLC({ ...args, runtime });
}

export async function getCanonicalSymbolResolutions(args: { symbols?: string[]; query?: string; tenantId?: string | null }) {
  const { adapter, runtime } = await resolveConfiguredMarketDataRuntime({ tenantId: args.tenantId ?? null });
  return adapter.resolveSymbols({ symbols: args.symbols, query: args.query, runtime });
}

export function applySyntheticQuoteMovement(quotes: CanonicalQuoteSnapshot[], now = Date.now()) {
  return quotes.map((quote) => {
    if (quote.sourceKind === "external") {
      return quote;
    }
    const scale = quote.last > 100 ? 0.0002 : 0.00008;
    const seed = Math.sin(now / 2500 + quote.symbol.charCodeAt(0)) * quote.last * scale;
    return {
      ...quote,
      bid: Number((quote.bid + seed).toFixed(5)),
      ask: Number((quote.ask + seed).toFixed(5)),
      last: Number((quote.last + seed).toFixed(5)),
      spread: Number(((quote.ask + seed) - (quote.bid + seed)).toFixed(5)),
      updatedAt: new Date(now).toISOString(),
    };
  });
}