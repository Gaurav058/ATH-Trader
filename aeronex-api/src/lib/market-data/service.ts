import { getMarketDataProvider, registerMarketDataProvider } from "@/lib/market-data/registry";
import { InternalSimulatedMarketDataAdapter } from "@/lib/market-data/providers/internal-simulated";
import type { CanonicalQuoteSnapshot, MarketDataInterval } from "@/lib/market-data/types";

const DEFAULT_MARKET_DATA_PROVIDER_KEY = "internal-simulated";

let registryInitialized = false;

export function ensureMarketDataRegistry() {
  if (registryInitialized) return;
  registerMarketDataProvider(new InternalSimulatedMarketDataAdapter());
  registryInitialized = true;
}

export function resolveMarketDataProviderKey() {
  return DEFAULT_MARKET_DATA_PROVIDER_KEY;
}

export async function getCanonicalQuotes(args: { symbols?: string[] | null }) {
  ensureMarketDataRegistry();
  const provider = getMarketDataProvider(resolveMarketDataProviderKey());
  return provider.getLatestQuotes({ symbols: args.symbols });
}

export async function getCanonicalOHLC(args: { symbol: string; interval: MarketDataInterval; limit: number }) {
  ensureMarketDataRegistry();
  const provider = getMarketDataProvider(resolveMarketDataProviderKey());
  return provider.getOHLC(args);
}

export function applySyntheticQuoteMovement(quotes: CanonicalQuoteSnapshot[], now = Date.now()) {
  return quotes.map((quote) => {
    const scale = quote.last > 100 ? 0.0002 : 0.00008;
    const seed = Math.sin(now / 2500 + quote.symbol.charCodeAt(0)) * quote.last * scale;
    return {
      ...quote,
      bid: Number((quote.bid + seed).toFixed(5)),
      ask: Number((quote.ask + seed).toFixed(5)),
      last: Number((quote.last + seed).toFixed(5)),
      updatedAt: new Date(now).toISOString(),
    };
  });
}