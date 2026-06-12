/**
 * Heikin Ashi derivation — Phase 5F.
 *
 * Pure client-side transform over the raw OHLC series returned by
 * /api/ohlc. ZERO feed impact: no extra upstream calls, no new
 * endpoints, no change to credit burn.
 *
 * Formula matches MetaQuotes' official Heiken_Ashi.mq5 (MT5 Examples)
 * exactly, INCLUDING the seed bar, so values diff cleanly against an
 * MT5 desktop chart on the same window:
 *
 *   seed (i = 0):
 *     haOpen  = (O0 + C0) / 2
 *     haClose = (O0 + H0 + L0 + C0) / 4
 *   recurrence (i > 0):
 *     haOpen  = (prevHaOpen + prevHaClose) / 2
 *     haClose = (O + H + L + C) / 4
 *     haHigh  = max(H, haOpen, haClose)
 *     haLow   = min(L, haOpen, haClose)
 *
 * NOTE ON CONVERGENCE: each bar carries half of the previous haOpen,
 * so a different seed contaminates roughly the first 15–20 bars.
 * Because the chart fetches more history than it displays (default
 * view shows the last ~140 of up to 500 bars), the visible window is
 * fully converged regardless of where the fetch boundary falls.
 */
import type { Candle } from "@/types";

export function toHeikinAshi(candles: Candle[]): Candle[] {
  const n = candles.length;
  if (n === 0) return [];
  const out: Candle[] = new Array(n);

  // Seed bar — MT5 Heiken_Ashi.mq5 convention.
  const first = candles[0];
  const seedClose = (first.o + first.h + first.l + first.c) / 4;
  const seedOpen = (first.o + first.c) / 2;
  out[0] = {
    t: first.t,
    o: seedOpen,
    h: Math.max(first.h, seedOpen, seedClose),
    l: Math.min(first.l, seedOpen, seedClose),
    c: seedClose,
  };

  for (let i = 1; i < n; i++) {
    const raw = candles[i];
    const prev = out[i - 1];
    const haOpen = (prev.o + prev.c) / 2;
    const haClose = (raw.o + raw.h + raw.l + raw.c) / 4;
    out[i] = {
      t: raw.t,
      o: haOpen,
      h: Math.max(raw.h, haOpen, haClose),
      l: Math.min(raw.l, haOpen, haClose),
      c: haClose,
    };
  }
  return out;
}
