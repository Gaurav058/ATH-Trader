import type { MarketDataProviderAdapter } from "@/lib/market-data/adapter";

const registry = new Map<string, MarketDataProviderAdapter>();

export function registerMarketDataProvider(adapter: MarketDataProviderAdapter) {
  registry.set(adapter.key, adapter);
}

export function hasMarketDataProvider(providerKey: string) {
  return registry.has(providerKey);
}

export function getMarketDataProvider(providerKey: string): MarketDataProviderAdapter {
  const adapter = registry.get(providerKey);
  if (!adapter) {
    throw new Error(`Unknown market data provider adapter: ${providerKey}`);
  }
  return adapter;
}

export function listMarketDataProviders() {
  return [...registry.values()].map((adapter) => adapter.getCapabilities());
}