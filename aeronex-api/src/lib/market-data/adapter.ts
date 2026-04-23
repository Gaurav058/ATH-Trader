import type {
  CanonicalOHLCEnvelope,
  CanonicalQuoteEnvelope,
  MarketDataInterval,
  ProviderCapabilityDescription,
  ProviderHealthStatus,
  SymbolResolutionEnvelope,
} from "@/lib/market-data/types";

export type LatestQuotesRequest = {
  symbols?: string[] | null;
};

export type OHLCRequest = {
  symbol: string;
  interval: MarketDataInterval;
  limit: number;
};

export type SymbolLookupRequest = {
  symbols?: string[];
  query?: string;
};

export interface MarketDataProviderAdapter {
  readonly key: string;
  getCapabilities(): ProviderCapabilityDescription;
  getLatestQuotes(input: LatestQuotesRequest): Promise<CanonicalQuoteEnvelope>;
  getOHLC(input: OHLCRequest): Promise<CanonicalOHLCEnvelope>;
  resolveSymbols(input: SymbolLookupRequest): Promise<SymbolResolutionEnvelope>;
  healthCheck(): Promise<ProviderHealthStatus>;
}