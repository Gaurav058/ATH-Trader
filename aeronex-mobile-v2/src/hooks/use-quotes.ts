/**
 * useQuotes — REST poll of /api/quotes for a list of symbols.
 * useQuote — single-symbol convenience.
 * useOhlc — historical candles for the chart screen.
 *
 * Live updates via SSE are dispatched into the React Query cache by
 * `quoteStream.subscribe(symbol)` (see src/lib/quotes.ts). Hooks below just
 * READ the cache via useQuery + queryClient.setQueryData updates.
 */
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import type { Quote, Candle } from "@/lib/api-types";

/**
 * Poll cadence math (updated 2026-06-10):
 *
 *   Mobile poll every 3s  →  20 calls/min from the client (matches web).
 *   Server cache TTL 30s  →  only every 10th poll misses cache and hits Twelve.
 *   Upstream rate          →  ~2 calls/min per active terminal.
 *   Daily budget (2 keys)  →  ~1600 credits/day combined.
 *   Headroom               →  ~13 active terminal-hours/day with no other load.
 *
 * IMPORTANT — synth tick cadence:
 *   When the canonical adapter is exhausted, /api/quotes synthesizes the
 *   response on every call (no caching of synth). The synth seed advances
 *   every second, so a 3s mobile poll yields a visibly-moving bid/ask
 *   stream during exhaustion. Raising the interval would make the UI
 *   appear "frozen" between updates without saving any credits (synth
 *   doesn't touch the upstream).
 */
const QUOTE_POLL_MS = 3_000;
const OHLC_POLL_MS = 15_000;

export function useQuotes(symbols: string[]) {
  const symbolKey = symbols.slice().sort().join(",");
  return useQuery({
    queryKey: ["quotes", symbolKey],
    enabled: symbols.length > 0,
    queryFn: () =>
      apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(symbols.join(","))}`),
    staleTime: 4_000,
    refetchInterval: QUOTE_POLL_MS,
    // Keep polling while the screen is blurred so when the user comes back the
    // displayed prices are already fresh. Server cache absorbs the cost.
    refetchIntervalInBackground: true,
    // On screen mount, force a re-fetch even if cache is "fresh" — the user
    // expects the trade screen to show NOW, not a value from 60s ago.
    refetchOnMount: "always",
    refetchOnReconnect: true,
  });
}

export function useQuote(symbol: string) {
  return useQuery({
    queryKey: ["quote", symbol],
    enabled: !!symbol,
    queryFn: () => apiGet<Quote>(`/api/quotes?symbols=${encodeURIComponent(symbol)}&single=1`),
    staleTime: 4_000,
    refetchInterval: QUOTE_POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnMount: "always",
    refetchOnReconnect: true,
  });
}

export function useOhlc(symbol: string, timeframe: string) {
  return useQuery({
    queryKey: ["ohlc", symbol, timeframe],
    enabled: !!symbol,
    queryFn: () =>
      apiGet<Candle[]>(
        `/api/ohlc?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(timeframe)}`,
      ),
    staleTime: 15_000,
    // Charts now actually advance. 30s cadence is fine for 1m bars because
    // Twelve Data only delivers one new 1m candle per minute anyway.
    refetchInterval: OHLC_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnMount: "always",
    refetchOnReconnect: true,
  });
}
