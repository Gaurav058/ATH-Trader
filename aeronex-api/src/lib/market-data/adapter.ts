import type {
  CanonicalOHLCEnvelope,
  CanonicalQuoteEnvelope,
  MarketDataInterval,
  ProviderCapabilityDescription,
  ProviderHealthStatus,
  SymbolResolutionEnvelope,
} from "@/lib/market-data/types";

export type RuntimeEnvironment = "PROD" | "STAGE" | "DEV";

export type MarketDataProviderRuntimeContext = {
  providerId: string | null;
  providerKey: string;
  credentialRef: string | null;
  credentialValue: string | null;
  runtimeConfig: Record<string, unknown> | null;
  tenantId: string | null;
  environment: RuntimeEnvironment;
};

export type LatestQuotesRequest = {
  symbols?: string[] | null;
  runtime: MarketDataProviderRuntimeContext;
};

export type OHLCRequest = {
  symbol: string;
  interval: MarketDataInterval;
  limit: number;
  runtime: MarketDataProviderRuntimeContext;
};

export type SymbolLookupRequest = {
  symbols?: string[];
  query?: string;
  runtime: MarketDataProviderRuntimeContext;
};

export type HealthCheckRequest = {
  runtime: MarketDataProviderRuntimeContext;
  probeSymbol?: string | null;
};

export interface MarketDataProviderAdapter {
  readonly key: string;
  getCapabilities(): ProviderCapabilityDescription;
  getLatestQuotes(input: LatestQuotesRequest): Promise<CanonicalQuoteEnvelope>;
  getOHLC(input: OHLCRequest): Promise<CanonicalOHLCEnvelope>;
  resolveSymbols(input: SymbolLookupRequest): Promise<SymbolResolutionEnvelope>;
  healthCheck(input: HealthCheckRequest): Promise<ProviderHealthStatus>;
}