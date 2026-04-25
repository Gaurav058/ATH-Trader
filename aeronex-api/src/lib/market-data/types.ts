export type MarketDataInterval = "1m" | "5m" | "15m" | "1h" | "4h" | "1d" | "1w";

export type CanonicalDataSourceKind = "synthetic" | "database" | "external";

export type FreshnessState = "fresh" | "stale" | "expired";

export type ProviderHealthState = "healthy" | "degraded" | "down" | "unknown";

export type CanonicalQuoteSnapshot = {
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  spread: number | null;
  dailyHigh: number | null;
  dailyLow: number | null;
  changePct: number;
  volume24h: number | null;
  updatedAt: string;
  providerKey: string;
  sourceKind: CanonicalDataSourceKind;
  freshness: FreshnessMetadata;
};

export type CanonicalOHLCBar = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type CanonicalOHLCSeries = {
  symbol: string;
  interval: MarketDataInterval;
  bars: CanonicalOHLCBar[];
  providerKey: string;
  sourceKind: CanonicalDataSourceKind;
  freshness: FreshnessMetadata;
};

export type SymbolAliasResolution = {
  providerKey: string;
  providerSymbol: string;
  canonicalSymbol: string | null;
  candidateCanonicalSymbol?: string | null;
  matched: boolean;
  reason?: "direct" | "alias" | "search" | "unmapped";
  confidence: number;
  displayName?: string | null;
  exchange?: string | null;
  instrumentType?: string | null;
  currency?: string | null;
  baseCurrency?: string | null;
  quoteCurrency?: string | null;
};

export type ProviderCapabilityDescription = {
  providerKey: string;
  label: string;
  supportsQuotes: boolean;
  supportsOHLC: boolean;
  supportsSymbolLookup: boolean;
  supportsHealthCheck: boolean;
  supportsStreaming: boolean;
  supportedIntervals?: MarketDataInterval[];
};

export type ProviderHealthStatus = {
  providerKey: string;
  status: ProviderHealthState;
  checkedAt: string;
  latencyMs: number | null;
  staleAfterMs: number;
  detail?: string;
};

export type FreshnessMetadata = {
  observedAt: string;
  ageMs: number;
  staleAfterMs: number;
  status: FreshnessState;
};

export type CanonicalQuoteEnvelope = {
  provider: ProviderCapabilityDescription;
  quotes: CanonicalQuoteSnapshot[];
  health: ProviderHealthStatus;
};

export type CanonicalOHLCEnvelope = {
  provider: ProviderCapabilityDescription;
  series: CanonicalOHLCSeries;
  health: ProviderHealthStatus;
};

export type SymbolResolutionEnvelope = {
  provider: ProviderCapabilityDescription;
  matches: SymbolAliasResolution[];
  health: ProviderHealthStatus;
};

export const SUPPORTED_MARKET_DATA_INTERVALS: MarketDataInterval[] = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];

export const DEFAULT_STALE_AFTER_MS = 15_000;