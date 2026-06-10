/**
 * Synthesized quote walker — fallback when the configured provider returns
 * empty (e.g. Twelve Data daily credit budget exhausted, network down).
 *
 * Deterministic-ish: seed from symbol + second so two consecutive calls
 * in the same second give the same prices (no false-flicker), but the
 * series walks naturally as time progresses.
 *
 * NOT for real trading — `providerKey` is set to "synthesized" and
 * `sourceKind` is "synthetic" so callers can flag this state to UI.
 */
import type { CanonicalQuoteSnapshot } from "./types";

// Reasonable mid prices to anchor the walker per symbol. Falls back to 1.00
// for unknown symbols.
const ANCHORS: Record<string, { mid: number; digits: number; spread: number; vol: number }> = {
  EURUSD: { mid: 1.0875, digits: 5, spread: 0.00003, vol: 0.0006 },
  GBPUSD: { mid: 1.2745, digits: 5, spread: 0.00004, vol: 0.0008 },
  USDJPY: { mid: 157.28, digits: 3, spread: 0.005, vol: 0.05 },
  AUDUSD: { mid: 0.6612, digits: 5, spread: 0.00004, vol: 0.0006 },
  USDCAD: { mid: 1.3645, digits: 5, spread: 0.00004, vol: 0.0006 },
  USDCHF: { mid: 0.8895, digits: 5, spread: 0.00004, vol: 0.0006 },
  EURGBP: { mid: 0.8534, digits: 5, spread: 0.00004, vol: 0.0005 },
  XAUUSD: { mid: 2384.0, digits: 2, spread: 0.3, vol: 4 },
  XAGUSD: { mid: 29.5, digits: 3, spread: 0.012, vol: 0.15 },
  BTCUSD: { mid: 67240, digits: 2, spread: 25, vol: 280 },
  ETHUSD: { mid: 3525, digits: 2, spread: 1.5, vol: 22 },
  XRPUSD: { mid: 0.52, digits: 5, spread: 0.0005, vol: 0.01 },
  LTCUSD: { mid: 78.5, digits: 2, spread: 0.1, vol: 1.2 },
  US30: { mid: 39142, digits: 1, spread: 2.5, vol: 50 },
  NAS100: { mid: 18124, digits: 1, spread: 2, vol: 60 },
  SPX500: { mid: 5276, digits: 1, spread: 0.5, vol: 14 },
  USOIL: { mid: 80.45, digits: 2, spread: 0.04, vol: 0.6 },
  WTI: { mid: 80.45, digits: 2, spread: 0.04, vol: 0.6 },
  BRENT: { mid: 84.2, digits: 2, spread: 0.04, vol: 0.6 },
  UKOIL: { mid: 84.2, digits: 2, spread: 0.04, vol: 0.6 },
};

/**
 * FNV-1a 32-bit hash — fast, no deps.
 */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function seededRand(symbol: string, second: number): number {
  const h = hash(`${symbol}|${second}`);
  return (h / 0xffffffff) * 2 - 1;
}

function synthesizeOne(symbol: string, now: number): CanonicalQuoteSnapshot {
  const anchor = ANCHORS[symbol] ?? { mid: 1.0, digits: 5, spread: 0.0001, vol: 0.001 };
  const second = Math.floor(now / 1000);
  // Smooth random walk anchored to `mid`.
  let walk = 0;
  for (let i = 0; i < 60; i++) {
    walk += seededRand(symbol, second - i) * Math.pow(0.96, i);
  }
  const mid = anchor.mid + walk * anchor.vol;
  const bid = +(mid - anchor.spread / 2).toFixed(anchor.digits);
  const ask = +(mid + anchor.spread / 2).toFixed(anchor.digits);
  const dailyHigh = +(mid + anchor.vol * 2).toFixed(anchor.digits);
  const dailyLow = +(mid - anchor.vol * 2).toFixed(anchor.digits);
  const changePct = +(seededRand(symbol, Math.floor(second / 86400)) * 2).toFixed(2);

  return {
    symbol,
    bid,
    ask,
    last: +mid.toFixed(anchor.digits),
    spread: +anchor.spread.toFixed(anchor.digits),
    dailyHigh,
    dailyLow,
    changePct,
    volume24h: null,
    updatedAt: new Date(now).toISOString(),
    providerKey: "synthesized",
    sourceKind: "synthetic",
    freshness: {
      observedAt: new Date(now).toISOString(),
      ageMs: 0,
      staleAfterMs: 5_000,
      status: "fresh",
    },
  };
}

export function synthesizeQuotes(symbols: string[], now = Date.now()): CanonicalQuoteSnapshot[] {
  return symbols.map((s) => synthesizeOne(s.toUpperCase(), now));
}

/**
 * Deterministic OHLC walker used by /api/ohlc when the canonical adapter
 * returns empty (typically: Twelve Data daily credit budget exhausted on
 * every key in the pool). The shape matches `normalizeOHLCSeries` output:
 *
 *   { t: <epoch ms>, o, h, l, c, v }
 *
 * Sort order is ASC (oldest first) to match the live adapter (which calls
 * Twelve Data with `order=ASC`). The chart panel (`CandlestickChart`)
 * assumes ASC ordering and renders the right-most bar as "now".
 *
 * Same seeding scheme as `synthesizeOne` — the result is stable across
 * calls within a bar window, so consecutive client polls don't see the
 * historical series jitter. Only the right-most (current) bar moves.
 */
const INTERVAL_SEC: Record<string, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
  "1w": 604800,
};

export function synthesizeOHLC(
  symbol: string,
  interval: string,
  limit: number,
  now = Date.now(),
): Array<{ t: number; o: number; h: number; l: number; c: number; v: number }> {
  const upper = symbol.toUpperCase();
  const anchor = ANCHORS[upper] ?? { mid: 1.0, digits: 5, spread: 0.0001, vol: 0.001 };
  const stepSec = INTERVAL_SEC[interval] ?? 3600;
  const cap = Math.max(1, Math.min(2000, Math.floor(limit) || 200));

  // Snap "now" down to the bar boundary so all callers within the same bar
  // see the same right-edge timestamp.
  const nowBarStartSec = Math.floor(now / 1000 / stepSec) * stepSec;
  const firstBarStartSec = nowBarStartSec - (cap - 1) * stepSec;

  // Seed prev close deterministically per (symbol, first-bar) so the series
  // doesn't drift when limit changes between requests.
  let prevClose = +(anchor.mid + seededRand(upper, firstBarStartSec) * anchor.vol).toFixed(anchor.digits);

  const bars: Array<{ t: number; o: number; h: number; l: number; c: number; v: number }> = [];
  for (let i = 0; i < cap; i++) {
    const barStartSec = firstBarStartSec + i * stepSec;
    const o = prevClose;
    // Multi-walk inside the bar keeps high/low realistically wider than
    // |open - close|, matching how real candles look.
    const w1 = seededRand(upper, barStartSec + 1) * anchor.vol;
    const w2 = seededRand(upper, barStartSec + 2) * anchor.vol;
    const w3 = seededRand(upper, barStartSec + 3) * anchor.vol;
    const c = +(o + w1 + w2 * 0.5).toFixed(anchor.digits);
    const h = +(Math.max(o, c) + Math.abs(w3) * 1.5).toFixed(anchor.digits);
    const l = +(Math.min(o, c) - Math.abs(w3) * 1.5).toFixed(anchor.digits);
    const v = Math.floor(1000 + Math.abs(w1) * 1_000_000);
    bars.push({
      t: barStartSec * 1000, // epoch ms
      o: +o.toFixed(anchor.digits),
      h,
      l,
      c,
      v,
    });
    prevClose = c;
  }
  return bars;
}
