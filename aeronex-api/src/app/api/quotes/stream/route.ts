import { authorize, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { applySyntheticQuoteMovement, getCanonicalQuotes } from "@/lib/market-data/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/quotes/stream
 * Server-Sent Events stream of quote ticks. Keeps the connection open and
 * pushes a `quote` event roughly every 1s with the jittered bid/ask/last
 * snapshot for the caller's symbol filter.
 *   ?symbols=EURUSD,XAUUSD    optional filter (default: all)
 *   ?hz=1                      ticks per second (1..5, default 1)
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
  const hzRaw = Number(url.searchParams.get("hz") ?? "1");
  const hz = Math.min(5, Math.max(1, isFinite(hzRaw) ? hzRaw : 1));
  const intervalMs = Math.round(1000 / hz);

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
