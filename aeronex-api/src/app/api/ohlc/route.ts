import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/ohlc?symbol=EURUSD&tf=1m&limit=200
 * Returns historical OHLC bars. Synthesised deterministically from the live
 * Quote row + a seeded random walk — fine for charting + backtests until a
 * real historical feed is wired in.
 *
 *   tf ∈ { 1m, 5m, 15m, 1h, 4h, 1d, 1w }
 *   limit ≤ 1000 (default 200)
 */
const TF_SECONDS: Record<string, number> = {
  "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400, "1w": 604800,
};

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
  const step = TF_SECONDS[tf];
  if (!step) return json400(`tf must be one of ${Object.keys(TF_SECONDS).join(", ")}`);

  const q = await prisma.quote.findUnique({ where: { symbol } });
  if (!q) return json400(`unknown symbol ${symbol}`);

  const base = Number(q.last);
  const scale = base > 100 ? 0.0008 : 0.00035;
  const seedBase = symbol.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const nowSec = Math.floor(Date.now() / 1000);
  const anchor = nowSec - (nowSec % step);

  const bars: Array<{ t: number; o: number; h: number; l: number; c: number; v: number }> = [];
  let prevClose = base;
  for (let i = limit - 1; i >= 0; i--) {
    const t = anchor - i * step;
    const r1 = Math.sin((t + seedBase) / 97) * scale * base;
    const r2 = Math.cos((t + seedBase) / 131) * scale * base;
    const open = Number((prevClose).toFixed(5));
    const close = Number((prevClose + r1).toFixed(5));
    const high = Number((Math.max(open, close) + Math.abs(r2)).toFixed(5));
    const low = Number((Math.min(open, close) - Math.abs(r2)).toFixed(5));
    const v = Math.round(1000 + Math.abs(Math.sin((t + seedBase) / 211)) * 5000);
    bars.push({ t, o: open, h: high, l: low, c: close, v });
    prevClose = close;
  }

  return json({ symbol, tf, bars });
}
