import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { getCanonicalOHLC, ProviderNotAllowedInProdError } from "@/lib/market-data/service";
import { marketDataDegradedResponse } from "@/lib/market-data/response";
import { SUPPORTED_MARKET_DATA_INTERVALS, type MarketDataInterval } from "@/lib/market-data/types";

/**
 * GET /api/ohlc?symbol=EURUSD&tf=1m&limit=200
 * Returns historical OHLC bars. Synthesised deterministically from the live
 * Quote row + a seeded random walk — fine for charting + backtests until a
 * real historical feed is wired in.
 *
 *   tf ∈ { 1m, 5m, 15m, 1h, 4h, 1d, 1w }
 *   limit ≤ 1000 (default 200)
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: false,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const symbol = url.searchParams.get("symbol")?.toUpperCase();
  const tf = url.searchParams.get("tf") ?? "1m";
  const limitRaw = Number(url.searchParams.get("limit") ?? "200");
  const limit = Math.min(1000, Math.max(1, isFinite(limitRaw) ? limitRaw : 200));
  if (!symbol) return json400("symbol is required");
  if (!SUPPORTED_MARKET_DATA_INTERVALS.includes(tf as MarketDataInterval)) {
    return json400(`tf must be one of ${SUPPORTED_MARKET_DATA_INTERVALS.join(", ")}`);
  }

  try {
    const envelope = await getCanonicalOHLC({ symbol, interval: tf as MarketDataInterval, limit, tenantId: ctx.tenantId });
    return json({ symbol: envelope.series.symbol, tf, bars: envelope.series.bars });
  } catch (error) {
    if (error instanceof ProviderNotAllowedInProdError) return marketDataDegradedResponse(error);
    // v1.1.0 live-only: any adapter failure (no FP bound, bad credential,
    // upstream HTTP error) is surfaced as 503 degraded so the chart UI can
    // render an empty "no live feed" state instead of breaking the request.
    return marketDataDegradedResponse(error, error instanceof Error ? error.message : `unknown symbol ${symbol}`);
  }
}
