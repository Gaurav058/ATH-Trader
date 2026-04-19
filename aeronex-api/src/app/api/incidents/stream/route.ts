import { authorize, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/incidents/stream
 * SSE stream of incident updates. Polls the Incident table every 3s and
 * pushes an `incident` event with the open/active incident list whenever the
 * list hash changes (naive change detection — fine for 10s of incidents).
 * INFRAOS only.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let lastHash = "";

      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      send("hello", { ok: true });

      const poll = async () => {
        try {
          const list = await prisma.incident.findMany({
            where: { status: { in: ["INVESTIGATING", "IDENTIFIED", "MITIGATED"] } },
            orderBy: [{ severity: "asc" }, { startedAt: "desc" }],
            take: 100,
          });
          const hash = list.map((i) => `${i.id}:${i.status}:${i.severity}`).join("|");
          if (hash !== lastHash) {
            lastHash = hash;
            send("incident", list);
          }
        } catch (e) {
          send("error", { message: e instanceof Error ? e.message : "poll failed" });
        }
      };

      await poll();
      const interval = setInterval(poll, 3000);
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
