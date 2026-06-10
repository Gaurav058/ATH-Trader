import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { getCanonicalOHLC, ProviderNotAllowedInProdError } from "@/lib/market-data/service";
import { synthesizeOHLC } from "@/lib/market-data/synthesize";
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
    if (!envelope.series.bars.length) throw new Error(`No OHLC bars returned for ${symbol}`);
    return json({ symbol: envelope.series.symbol, tf, bars: envelope.series.bars });
  } catch (error) {
    // Mirror /api/quotes and /api/trades policy: when the canonical adapter
    // is exhausted (Twelve Data daily credit cap on every key in the pool)
    // or the configured provider isn't allowed in prod, fall back to the
    // deterministic synth walker so the chart keeps painting candles
    // instead of staying stuck on "Loading chart data…".
    //
    // We surface provenance via the `provenance` field + a response header,
    // so the client can downgrade the FeedStatusPill to "Simulated" exactly
    // the same way /api/quotes does.
    const reason = error instanceof ProviderNotAllowedInProdError
      ? `provider-not-allowed:${error.reason}`
      : error instanceof Error
        ? error.message
        : "unknown";
    const bars = synthesizeOHLC(symbol, tf, limit);
    return new Response(
      JSON.stringify({ symbol, tf, bars, provenance: "simulated" }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Provider-Provenance": "simulated",
          "X-Provider-Fallback-Reason": reason.slice(0, 200),
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
