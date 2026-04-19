import { authorize, json, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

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

  const rows = await prisma.quote.findMany({
    where: symbols ? { symbol: { in: symbols } } : {},
    orderBy: { symbol: "asc" },
  });

  // Apply micro-jitter (±0.05% band) for live-feed feel
  const now = Date.now();
  const out = rows.map((q) => {
    const scale = q.last.toString().includes(".") && Number(q.last) > 100 ? 0.0002 : 0.00008;
    const seed = Math.sin(now / 2500 + q.symbol.charCodeAt(0)) * Number(q.last) * scale;
    const last = Number((Number(q.last) + seed).toFixed(5));
    const bid  = Number((Number(q.bid)  + seed).toFixed(5));
    const ask  = Number((Number(q.ask)  + seed).toFixed(5));
    return {
      symbol: q.symbol,
      bid, ask, last,
      dailyHigh:  Number(q.dailyHigh),
      dailyLow:   Number(q.dailyLow),
      changePct:  Number(q.changePct),
      volume24h:  q.volume24h ? Number(q.volume24h) : null,
      updatedAt:  new Date().toISOString(),
    };
  });
  return json(out);
}
