import { authorize, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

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

      // Load once, then re-jitter on each tick
      const rows = await prisma.quote.findMany({
        where: symbols ? { symbol: { in: symbols } } : {},
        orderBy: { symbol: "asc" },
      });

      const tick = () => {
        const now = Date.now();
        const out = rows.map((q) => {
          const scale = Number(q.last) > 100 ? 0.0002 : 0.00008;
          const seed = Math.sin(now / 2500 + q.symbol.charCodeAt(0)) * Number(q.last) * scale;
          return {
            symbol: q.symbol,
            bid: Number((Number(q.bid) + seed).toFixed(5)),
            ask: Number((Number(q.ask) + seed).toFixed(5)),
            last: Number((Number(q.last) + seed).toFixed(5)),
            changePct: Number(q.changePct),
            updatedAt: new Date(now).toISOString(),
          };
        });
        send("quote", out);
      };

      const interval = setInterval(tick, intervalMs);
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
