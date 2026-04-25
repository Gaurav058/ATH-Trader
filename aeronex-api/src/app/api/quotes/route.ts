import { authorize, json, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { applySyntheticQuoteMovement, getCanonicalQuotes } from "@/lib/market-data/service";
import { marketDataDegradedResponse } from "@/lib/market-data/response";

/**
 * GET /api/quotes
 * Returns market quotes from the Quote model. Adds a small deterministic-ish
 * jitter so the UI can tick in near-real-time without a real feed.
 *   ?symbols=EURUSD,XAUUSD    optional filter
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: false,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const symbolsParam = url.searchParams.get("symbols");
  const symbols = symbolsParam
    ? symbolsParam.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)
    : null;

  const envelope = await getCanonicalQuotes({ symbols, tenantId: ctx.tenantId }).catch((e) => e);
  if (envelope instanceof Error) return marketDataDegradedResponse(envelope);
  const out = applySyntheticQuoteMovement(envelope.quotes).map((quote) => ({
    symbol: quote.symbol,
    bid: quote.bid,
    ask: quote.ask,
    last: quote.last,
    dailyHigh: quote.dailyHigh,
    dailyLow: quote.dailyLow,
    changePct: quote.changePct,
    volume24h: quote.volume24h,
    updatedAt: quote.updatedAt,
  }));
  return json(out);
}
