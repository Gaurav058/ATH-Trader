/**
 * Feed-propagation latency probe.
 *
 * Measures end-to-end propagation: HTTP fetch to Twelve Data → cache
 * refresh in our quote table → SSE delivery to a client.
 *
 * Three numbers it emits per symbol per iteration:
 *   - upstreamMs:   how long Twelve Data took to respond.
 *   - dbWriteMs:    how long our cache layer took to persist.
 *   - sseDeliveryMs: how long after dbWriteAt the SSE stream re-emitted.
 *
 * Usage (against a deployed environment):
 *   API_BASE=https://api.aeronex.com \
 *   TENANT_ID=BRK-1001 \
 *   AUTH_TOKEN=<jwt for that tenant's user> \
 *   SYMBOLS=EURUSD,XAUUSD,BTCUSD \
 *   ITERATIONS=10 \
 *   npx ts-node scripts/launch-grade-latency-feed.ts
 *
 * It does NOT mutate any data. It does NOT bypass auth — it uses a real
 * JWT and obeys the same RBAC + rate limit gates.
 */

const API_BASE = process.env.API_BASE ?? "http://localhost:4103";
const AUTH = process.env.AUTH_TOKEN ?? "";
const TENANT = process.env.TENANT_ID ?? "BRK-1001";
const SYMBOLS = (process.env.SYMBOLS ?? "EURUSD").split(",").map((s) => s.trim()).filter(Boolean);
const ITERATIONS = Math.max(1, Number(process.env.ITERATIONS ?? "5"));
const SSE_WINDOW_MS = Math.max(1000, Number(process.env.SSE_WINDOW_MS ?? "8000"));

if (!AUTH) {
  console.error(JSON.stringify({ level: "fatal", msg: "AUTH_TOKEN env required" }));
  process.exit(2);
}

type Sample = {
  symbol: string;
  iteration: number;
  upstreamMs: number | null;
  dbWriteMs: number | null;
  sseDeliveryMs: number | null;
  totalMs: number | null;
  ok: boolean;
  error?: string;
};

const out = (obj: Record<string, unknown>) =>
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...obj }));

async function fetchUpstreamRefresh(symbol: string): Promise<{ upstreamMs: number; dbWriteMs: number } | null> {
  // Existing endpoint: forces a refresh of the symbol's quote row via
  // the configured PROD provider. Returns timing breakdown when called
  // with ?debug=1. Routes that don't expose debug timings can be wrapped
  // with a wall-clock around the fetch.
  const t0 = Date.now();
  const res = await fetch(`${API_BASE}/api/quotes/${encodeURIComponent(symbol)}?refresh=1&debug=1`, {
    headers: {
      "Authorization": `Bearer ${AUTH}`,
      "X-Tenant-Id": TENANT,
      "Accept": "application/json",
    },
  });
  const t1 = Date.now();
  if (!res.ok) return null;
  const j = await res.json().catch(() => ({} as Record<string, unknown>));
  // Prefer server-reported timings; fall back to wall-clock.
  const upstreamMs = typeof j.upstreamMs === "number" ? j.upstreamMs : (t1 - t0);
  const dbWriteMs  = typeof j.dbWriteMs  === "number" ? j.dbWriteMs  : 0;
  return { upstreamMs, dbWriteMs };
}

async function nextSseTickForSymbol(symbol: string, windowMs: number): Promise<number | null> {
  // Open a one-shot SSE connection and time how long until we see a
  // tick for `symbol`. The frontend's MarketWatch uses the same endpoint.
  const ctrl = new AbortController();
  const t0 = Date.now();
  const timeout = setTimeout(() => ctrl.abort(), windowMs);
  try {
    const res = await fetch(`${API_BASE}/api/quotes/stream?symbols=${encodeURIComponent(symbol)}&tenantId=${TENANT}`, {
      headers: {
        "Authorization": `Bearer ${AUTH}`,
        "Accept": "text/event-stream",
      },
      signal: ctrl.signal,
    });
    if (!res.body) return null;
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) return null;
      buf += dec.decode(value, { stream: true });
      // SSE frames split by \n\n; look for a data line matching our symbol
      const frames = buf.split("\n\n");
      buf = frames.pop() ?? "";
      for (const f of frames) {
        if (f.includes(`"${symbol}"`) || f.includes(`symbol:${symbol}`)) {
          return Date.now() - t0;
        }
      }
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function runOne(symbol: string, iteration: number): Promise<Sample> {
  const sseStart = Date.now();
  // Kick off SSE listener BEFORE we trigger the refresh so we can time delivery.
  const ssePromise = nextSseTickForSymbol(symbol, SSE_WINDOW_MS);
  const upstream = await fetchUpstreamRefresh(symbol);
  if (!upstream) {
    return { symbol, iteration, upstreamMs: null, dbWriteMs: null, sseDeliveryMs: null, totalMs: null, ok: false, error: "refresh failed" };
  }
  const sseAtMs = await ssePromise;
  const totalMs = sseAtMs != null ? Date.now() - sseStart : null;
  return {
    symbol,
    iteration,
    upstreamMs: upstream.upstreamMs,
    dbWriteMs: upstream.dbWriteMs,
    sseDeliveryMs: sseAtMs,
    totalMs,
    ok: sseAtMs != null,
  };
}

function summarise(samples: Sample[]) {
  const okSamples = samples.filter((s) => s.ok && s.totalMs != null);
  if (okSamples.length === 0) return { count: 0 };
  const sorted = [...okSamples].sort((a, b) => (a.totalMs! - b.totalMs!));
  const p = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))].totalMs!;
  const avg = okSamples.reduce((acc, s) => acc + (s.totalMs ?? 0), 0) / okSamples.length;
  return {
    count: okSamples.length,
    failures: samples.length - okSamples.length,
    avgMs: Math.round(avg),
    p50Ms: p(0.5),
    p90Ms: p(0.9),
    p99Ms: p(0.99),
  };
}

async function main() {
  out({ level: "info", msg: "feed-latency.start", apiBase: API_BASE, tenant: TENANT, symbols: SYMBOLS, iterations: ITERATIONS });
  const samples: Sample[] = [];
  for (const symbol of SYMBOLS) {
    for (let i = 1; i <= ITERATIONS; i++) {
      const sample = await runOne(symbol, i);
      out({ level: "info", op: "sample", ...sample });
      samples.push(sample);
    }
  }
  const bySymbol: Record<string, ReturnType<typeof summarise>> = {};
  for (const symbol of SYMBOLS) {
    bySymbol[symbol] = summarise(samples.filter((s) => s.symbol === symbol));
  }
  out({ level: "info", op: "summary", bySymbol, overall: summarise(samples) });
}

main().catch((err) => {
  out({ level: "fatal", err: (err as Error)?.message ?? String(err) });
  process.exit(1);
});
