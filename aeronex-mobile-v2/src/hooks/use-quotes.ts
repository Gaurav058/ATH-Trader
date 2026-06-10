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

export function useQuotes(symbols: string[]) {
  const symbolKey = symbols.slice().sort().join(",");
  return useQuery({
    queryKey: ["quotes", symbolKey],
    enabled: symbols.length > 0,
    queryFn: () =>
      apiGet<Quote[]>(`/api/quotes?symbols=${encodeURIComponent(symbols.join(","))}`),
    staleTime: 30_000,
    // 90s REST poll = ~960 calls/day @ continuous use, which sits under
    // Twelve Data basic's 800/day credit budget IF SSE handles between-polls
    // updates. Bump down to 30s when you upgrade the plan; bump to 5min if
    // running on a single tester without SSE.
    refetchInterval: 90_000,
    // Don't poll in background — saves credits while app is closed.
    refetchIntervalInBackground: false,
  });
}

export function useQuote(symbol: string) {
  return useQuery({
    queryKey: ["quote", symbol],
    enabled: !!symbol,
    queryFn: () => apiGet<Quote>(`/api/quotes?symbols=${encodeURIComponent(symbol)}&single=1`),
    staleTime: 5_000,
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
    staleTime: 30_000,
  });
}
