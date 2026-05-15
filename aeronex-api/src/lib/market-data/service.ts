import { ensureMarketDataRegistry, resolveConfiguredMarketDataRuntime, resolveMarketDataProviderKey, ProviderNotAllowedInProdError } from "@/lib/market-data/runtime";
import type { CanonicalQuoteSnapshot, MarketDataInterval } from "@/lib/market-data/types";

export { ensureMarketDataRegistry, resolveMarketDataProviderKey, ProviderNotAllowedInProdError } from "@/lib/market-data/runtime";

/**
 * v1.1.0 "live-only" lockdown
 * ────────────────────────────
 * Quote/OHLC/symbol services now refuse to substitute the internal-simulated
 * adapter. If no Feed Provider is bound (or the bound provider's adapter
 * throws), the error is surfaced to the caller — the terminals are expected
 * to render an empty "no live feed" state rather than synthetic numbers.
 *
 * Rationale: synthetic data created confusion in QA because it looked like a
 * working integration. The InfraOS admin must explicitly bind a FeedProvider
 * with a working credential (raw API key or env pointer) before quotes flow.
 *
 * `allowFallback: false` is passed to `resolveConfiguredMarketDataRuntime` so
 * the runtime resolver never produces a simulated adapter either.
 */

export async function getCanonicalQuotes(args: { symbols?: string[] | null; tenantId?: string | null }) {
  const { adapter, runtime } = await resolveConfiguredMarketDataRuntime({
    tenantId: args.tenantId ?? null,
    allowFallback: false,
  });
  return adapter.getLatestQuotes({ symbols: args.symbols, runtime });
}

export async function getCanonicalOHLC(args: { symbol: string; interval: MarketDataInterval; limit: number; tenantId?: string | null }) {
  const { adapter, runtime } = await resolveConfiguredMarketDataRuntime({
    tenantId: args.tenantId ?? null,
    allowFallback: false,
  });
  return adapter.getOHLC({ ...args, runtime });
}

export async function getCanonicalSymbolResolutions(args: { symbols?: string[]; query?: string; tenantId?: string | null }) {
  const { adapter, runtime } = await resolveConfiguredMarketDataRuntime({
    tenantId: args.tenantId ?? null,
    allowFallback: false,
  });
  return adapter.resolveSymbols({ symbols: args.symbols, query: args.query, runtime });
}

/**
 * Retained as a no-op so existing call sites (legacy chart smoothing) still
 * compile. Synthetic movement is OFF — quotes always pass through unchanged.
 * Removed entirely in a follow-up once callers are migrated.
 */
export function applySyntheticQuoteMovement(quotes: CanonicalQuoteSnapshot[], _now = Date.now()) {
  return quotes;
}