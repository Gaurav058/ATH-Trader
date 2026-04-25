import {
  DEFAULT_STALE_AFTER_MS,
  type CanonicalOHLCBar,
  type CanonicalOHLCSeries,
  type CanonicalQuoteSnapshot,
  type MarketDataInterval,
  type SymbolAliasResolution,
} from "@/lib/market-data/types";
import { evaluateFreshness } from "@/lib/market-data/freshness";

function toFiniteNumber(value: number | string | null | undefined, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function toNullableNumber(value: number | string | null | undefined) {
  if (value == null || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function normalizeObservedAt(input?: Date | string) {
  if (!input) return new Date().toISOString();
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

function normalizeBarTimestamp(value: number | string | Date) {
  // Return milliseconds (not seconds) for chart component compatibility
  if (value instanceof Date) return Math.floor(value.getTime());
  if (typeof value === "number") {
    // If value > 9_999_999_999, assume it's already in milliseconds; otherwise assume seconds
    return value > 9_999_999_999 ? Math.floor(value) : Math.floor(value * 1000);
  }
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const parsed = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  return Number.isNaN(parsed.getTime()) ? Math.floor(Date.now()) : Math.floor(parsed.getTime());
}

function toCanonicalSymbol(value: string | null | undefined) {
  if (!value) return null;
  const normalized = value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return normalized || null;
}

type NormalizeQuoteInput = {
  providerKey: string;
  symbol: string;
  bid?: number | string | null;
  ask?: number | string | null;
  last: number | string;
  spread?: number | string | null;
  dailyHigh?: number | string | null;
  dailyLow?: number | string | null;
  changePct?: number | string | null;
  volume24h?: number | string | null;
  updatedAt?: Date | string;
  sourceKind?: "synthetic" | "database" | "external";
  staleAfterMs?: number;
};

export function normalizeQuoteSnapshot(input: NormalizeQuoteInput): CanonicalQuoteSnapshot {
  const last = toFiniteNumber(input.last);
  const explicitBid = toNullableNumber(input.bid);
  const explicitAsk = toNullableNumber(input.ask);
  const explicitSpread = toNullableNumber(input.spread);
  const derivedSpread = explicitSpread
    ?? (explicitBid != null && explicitAsk != null ? Math.max(0, explicitAsk - explicitBid) : Math.max(last * 0.0002, 0.00001));
  const bid = explicitBid ?? Number((last - derivedSpread / 2).toFixed(6));
  const ask = explicitAsk ?? Number((last + derivedSpread / 2).toFixed(6));
  return {
    symbol: input.symbol.toUpperCase(),
    bid,
    ask,
    last,
    spread: Number((ask - bid).toFixed(6)),
    dailyHigh: toNullableNumber(input.dailyHigh),
    dailyLow: toNullableNumber(input.dailyLow),
    changePct: toFiniteNumber(input.changePct, 0),
    volume24h: toNullableNumber(input.volume24h),
    updatedAt: normalizeObservedAt(input.updatedAt),
    providerKey: input.providerKey,
    sourceKind: input.sourceKind ?? "database",
    freshness: evaluateFreshness(input.updatedAt ?? new Date(), input.staleAfterMs ?? DEFAULT_STALE_AFTER_MS),
  };
}

export function normalizeOHLCSeries(args: {
  providerKey: string;
  symbol: string;
  interval: MarketDataInterval;
  bars: Array<CanonicalOHLCBar | { t: number | string | Date; o: number | string; h: number | string; l: number | string; c: number | string; v: number | string }>;
  observedAt?: Date | string;
  sourceKind?: "synthetic" | "database" | "external";
  staleAfterMs?: number;
}): CanonicalOHLCSeries {
  const observedAt = args.observedAt ?? new Date();
  const bars = args.bars
    .map((bar) => ({
      t: normalizeBarTimestamp(bar.t),
      o: toFiniteNumber(bar.o),
      h: toFiniteNumber(bar.h),
      l: toFiniteNumber(bar.l),
      c: toFiniteNumber(bar.c),
      v: toFiniteNumber(bar.v),
    }))
    .sort((left, right) => left.t - right.t);
  return {
    symbol: args.symbol.toUpperCase(),
    interval: args.interval,
    bars,
    providerKey: args.providerKey,
    sourceKind: args.sourceKind ?? "database",
    freshness: evaluateFreshness(observedAt, args.staleAfterMs ?? DEFAULT_STALE_AFTER_MS),
  };
}

export function normalizeSymbolResolution(args: {
  providerKey: string;
  providerSymbol: string;
  canonicalSymbol?: string | null;
  candidateCanonicalSymbol?: string | null;
  reason?: SymbolAliasResolution["reason"];
  confidence?: number;
  displayName?: string | null;
  exchange?: string | null;
  instrumentType?: string | null;
  currency?: string | null;
  baseCurrency?: string | null;
  quoteCurrency?: string | null;
}): SymbolAliasResolution {
  const canonicalSymbol = toCanonicalSymbol(args.canonicalSymbol);
  return {
    providerKey: args.providerKey,
    providerSymbol: args.providerSymbol,
    canonicalSymbol,
    candidateCanonicalSymbol: toCanonicalSymbol(args.candidateCanonicalSymbol),
    matched: canonicalSymbol != null,
    reason: args.reason ?? (canonicalSymbol ? "direct" : "unmapped"),
    confidence: args.confidence ?? (canonicalSymbol ? 1 : 0),
    displayName: args.displayName ?? null,
    exchange: args.exchange ?? null,
    instrumentType: args.instrumentType ?? null,
    currency: args.currency ?? null,
    baseCurrency: args.baseCurrency ?? null,
    quoteCurrency: args.quoteCurrency ?? null,
  };
}