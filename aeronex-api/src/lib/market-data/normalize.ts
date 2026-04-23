import {
  DEFAULT_STALE_AFTER_MS,
  type CanonicalOHLCBar,
  type CanonicalOHLCSeries,
  type CanonicalQuoteSnapshot,
  type MarketDataInterval,
  type SymbolAliasResolution,
} from "@/lib/market-data/types";
import { evaluateFreshness } from "@/lib/market-data/freshness";

type NormalizeQuoteInput = {
  providerKey: string;
  symbol: string;
  bid: number | string;
  ask: number | string;
  last: number | string;
  dailyHigh?: number | string | null;
  dailyLow?: number | string | null;
  changePct?: number | string | null;
  volume24h?: number | string | null;
  updatedAt?: Date | string;
  sourceKind?: "synthetic" | "database" | "external";
  staleAfterMs?: number;
};

export function normalizeQuoteSnapshot(input: NormalizeQuoteInput): CanonicalQuoteSnapshot {
  const updatedAt = input.updatedAt ?? new Date();
  return {
    symbol: input.symbol.toUpperCase(),
    bid: Number(input.bid),
    ask: Number(input.ask),
    last: Number(input.last),
    dailyHigh: input.dailyHigh == null ? null : Number(input.dailyHigh),
    dailyLow: input.dailyLow == null ? null : Number(input.dailyLow),
    changePct: input.changePct == null ? 0 : Number(input.changePct),
    volume24h: input.volume24h == null ? null : Number(input.volume24h),
    updatedAt: new Date(updatedAt).toISOString(),
    providerKey: input.providerKey,
    sourceKind: input.sourceKind ?? "database",
    freshness: evaluateFreshness(updatedAt, input.staleAfterMs ?? DEFAULT_STALE_AFTER_MS),
  };
}

export function normalizeOHLCSeries(args: {
  providerKey: string;
  symbol: string;
  interval: MarketDataInterval;
  bars: CanonicalOHLCBar[];
  observedAt?: Date | string;
  sourceKind?: "synthetic" | "database" | "external";
  staleAfterMs?: number;
}): CanonicalOHLCSeries {
  const observedAt = args.observedAt ?? new Date();
  return {
    symbol: args.symbol.toUpperCase(),
    interval: args.interval,
    bars: args.bars,
    providerKey: args.providerKey,
    sourceKind: args.sourceKind ?? "database",
    freshness: evaluateFreshness(observedAt, args.staleAfterMs ?? DEFAULT_STALE_AFTER_MS),
  };
}

export function normalizeSymbolResolution(args: {
  providerKey: string;
  providerSymbol: string;
  canonicalSymbol?: string | null;
  reason?: SymbolAliasResolution["reason"];
  confidence?: number;
}): SymbolAliasResolution {
  const canonicalSymbol = args.canonicalSymbol?.toUpperCase() ?? null;
  return {
    providerKey: args.providerKey,
    providerSymbol: args.providerSymbol,
    canonicalSymbol,
    matched: canonicalSymbol != null,
    reason: args.reason ?? (canonicalSymbol ? "direct" : "unmapped"),
    confidence: args.confidence ?? (canonicalSymbol ? 1 : 0),
  };
}