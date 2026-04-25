import { ensureMarketDataRegistry, resolveConfiguredMarketDataRuntime, resolveMarketDataProviderKey, getInternalSimulatedFallback, ProviderNotAllowedInProdError } from "@/lib/market-data/runtime";
import { isProdStrict } from "@/lib/runtime-mode";
import type { CanonicalQuoteSnapshot, MarketDataInterval } from "@/lib/market-data/types";

export { ensureMarketDataRegistry, resolveMarketDataProviderKey, ProviderNotAllowedInProdError } from "@/lib/market-data/runtime";

export async function getCanonicalQuotes(args: { symbols?: string[] | null; tenantId?: string | null }) {
  const { adapter, runtime, fallback } = await resolveConfiguredMarketDataRuntime({ tenantId: args.tenantId ?? null });
  try {
    return await adapter.getLatestQuotes({ symbols: args.symbols, runtime });
  } catch (error) {
    if (isProdStrict()) throw error;
    if (!fallback) {
      const { adapter: fallbackAdapter, runtime: fallbackRuntime } = getInternalSimulatedFallback(args);
      return fallbackAdapter.getLatestQuotes({ symbols: args.symbols, runtime: fallbackRuntime });
    }
    throw error;
  }
}

export async function getCanonicalOHLC(args: { symbol: string; interval: MarketDataInterval; limit: number; tenantId?: string | null }) {
  const { adapter, runtime, fallback } = await resolveConfiguredMarketDataRuntime({ tenantId: args.tenantId ?? null });
  try {
    return await adapter.getOHLC({ ...args, runtime });
  } catch (error) {
    // HARD LOCK: never fall back to simulated OHLC in production.
    if (isProdStrict()) throw error;
    if (!fallback) {
      const { adapter: fallbackAdapter, runtime: fallbackRuntime } = getInternalSimulatedFallback(args);
      return fallbackAdapter.getOHLC({ ...args, runtime: fallbackRuntime });
    }
    throw error;
  }
}

export async function getCanonicalSymbolResolutions(args: { symbols?: string[]; query?: string; tenantId?: string | null }) {
  const { adapter, runtime, fallback } = await resolveConfiguredMarketDataRuntime({ tenantId: args.tenantId ?? null });
  try {
    return await adapter.resolveSymbols({ symbols: args.symbols, query: args.query, runtime });
  } catch (error) {
    if (isProdStrict()) throw error;
    if (!fallback) {
      const { adapter: fallbackAdapter, runtime: fallbackRuntime } = getInternalSimulatedFallback(args);
      return fallbackAdapter.resolveSymbols({ symbols: args.symbols, query: args.query, runtime: fallbackRuntime });
    }
    throw error;
  }
}

export function applySyntheticQuoteMovement(quotes: CanonicalQuoteSnapshot[], now = Date.now()) {
  // In strict production, never synthesise movement.
  if (isProdStrict()) return quotes;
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