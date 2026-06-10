import { authorize, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { applySyntheticQuoteMovement, getCanonicalQuotes } from "@/lib/market-data/service";
import { synthesizeQuotes } from "@/lib/market-data/synthesize";
import { prisma } from "@/lib/prisma";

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

      // Resolve the symbol list the synth fallback should use when canonical
      // is empty. If the caller passed `?symbols=A,B,C` we use those; if not,
      // we fall back to ACTIVE SymbolMaster codes so the stream keeps
      // pushing something useful instead of an empty array. The SymbolMaster
      // lookup happens once per stream (not per tick) because the catalog
      // changes rarely and we'd otherwise hammer the DB at hz×N.
      let synthSymbolList: string[] | null = symbols;
      const ensureSynthSymbols = async (): Promise<string[]> => {
        if (synthSymbolList && synthSymbolList.length > 0) return synthSymbolList;
        try {
          const rows = await prisma.symbolMaster.findMany({
            where: { status: "ACTIVE" },
            select: { code: true },
            orderBy: { code: "asc" },
            take: 50,
          });
          synthSymbolList = rows.map((r) => r.code);
        } catch {
          synthSymbolList = [];
        }
        return synthSymbolList;
      };

      const tick = async () => {
        try {
          const envelope = await getCanonicalQuotes({ symbols, tenantId: ctx.tenantId });
          let outQuotes = applySyntheticQuoteMovement(envelope.quotes);

          // Canonical empty → synthesize. Mirrors /api/quotes policy so the
          // chart panel's bid/ask, the trade ticket's displayed price, and
          // any other SSE consumer keep ticking when the upstream key pool
          // is exhausted (typical: free-tier daily credit cap).
          if (outQuotes.length === 0) {
            const list = await ensureSynthSymbols();
            if (list.length > 0) {
              outQuotes = synthesizeQuotes(list);
            }
          }

          // Top up partial coverage too — e.g. Twelve Data returns EURUSD
          // but not WTI, we synth the misses so the stream is always
          // complete for the caller's symbol list.
          if (symbols && symbols.length > 0) {
            const have = new Set(outQuotes.map((q) => q.symbol.toUpperCase()));
            const missing = symbols.filter((s) => !have.has(s));
            if (missing.length > 0) {
              outQuotes = [...outQuotes, ...synthesizeQuotes(missing)];
            }
          }

          const out = outQuotes.map((quote) => ({
            symbol: quote.symbol,
            bid: quote.bid,
            ask: quote.ask,
            last: quote.last,
            changePct: quote.changePct,
            updatedAt: quote.updatedAt,
            provenance: (quote as { providerKey?: string }).providerKey === "synthesized" ? "simulated" : "live",
          }));
          send("quote", out);
        } catch {
          // Adapter threw (provider not allowed, credential missing, etc.).
          // Don't emit `error` and risk closing the stream — synthesize a
          // batch so the UI keeps painting.
          const list = await ensureSynthSymbols();
          if (list.length > 0) {
            const synth = synthesizeQuotes(list).map((quote) => ({
              symbol: quote.symbol,
              bid: quote.bid,
              ask: quote.ask,
              last: quote.last,
              changePct: quote.changePct,
              updatedAt: quote.updatedAt,
              provenance: "simulated" as const,
            }));
            send("quote", synth);
          }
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
