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
 * Poll cadence math (updated 2026-06-10 after adding TWELVE_DATA_API_KEY_2):
 *
 *   Mobile poll every 5s  →  12 calls/min from the client.
 *   Server cache TTL 30s  →  only every 6th poll misses cache and hits Twelve.
 *   Upstream rate          →  ~2 calls/min per active terminal.
 *   Daily budget (2 keys)  →  ~1600 credits/day combined.
 *   Headroom               →  ~13 active terminal-hours/day with no other load.
 *
 * If the budget heats up later, raise this back to 10_000 or 15_000. Twelve
 * Data basic timestamps are minute-aligned anyway — polling faster than the
 * server cache TTL doesn't return fresher data, it only burns credits.
 */
const QUOTE_POLL_MS = 5_000;
const OHLC_POLL_MS = 30_000;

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
