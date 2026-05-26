import { authorize, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { applySyntheticQuoteMovement, getCanonicalQuotes } from "@/lib/market-data/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/quotes/stream
 * Server-Sent Events stream of quote ticks. Keeps the connection open and
 * pushes a `quote` event with the current bid/ask/last snapshot for the
 * caller's symbol filter.
 *   ?symbols=EURUSD,XAUUSD    optional filter (default: all)
 *   ?hz=0.2                    ticks per second (0.05..5, default 0.2)
 *
 * Tick cadence rationale
 * ──────────────────────
 * Default hz=0.2 (= one tick every 5s) matches the Twelve Data basic-tier
 * cache TTL (30s) and minute-aligned upstream cadence. On basic tier the
 * upstream cannot return a fresher quote than once per minute, so polling
 * faster only burns credits. Caching in the provider layer collapses
 * sub-TTL ticks into zero upstream calls. Heavy users (Grow tier) can bump
 * hz up to 5 via the query param.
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
  const hzRaw = Number(url.searchParams.get("hz") ?? "0.2");
  // Clamp 0.05Hz (one tick / 20s) to 5Hz. Default is 0.2Hz on basic tier.
  const hz = Math.min(5, Math.max(0.05, isFinite(hzRaw) ? hzRaw : 0.2));
  const intervalMs = Math.max(200, Math.round(1000 / hz));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(payload));
      };

      send("hello", { ok: true, hz, symbols });

      const tick = async () => {
        try {
          const envelope = await getCanonicalQuotes({ symbols, tenantId: ctx.tenantId });
          const out = applySyntheticQuoteMovement(envelope.quotes).map((quote) => ({
            symbol: quote.symbol,
            bid: quote.bid,
            ask: quote.ask,
            last: quote.last,
            changePct: quote.changePct,
            updatedAt: quote.updatedAt,
          }));
          send("quote", out);
        } catch (error) {
          send("error", { message: error instanceof Error ? error.message : "quote stream failed" });
        }
      };

      void tick();
      const interval = setInterval(() => { void tick(); }, intervalMs);
      const heartbeat = setInterval(() => send("ping", { t: Date.now() }), 15000);

      const abort = () => {
        if (closed) return;
        closed = true;
        clearInterval(interval);
        clearInterval(heartbeat);
        try { controller.close(); } catch {}
      };

      req.signal.addEventListener("abort", abort);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
