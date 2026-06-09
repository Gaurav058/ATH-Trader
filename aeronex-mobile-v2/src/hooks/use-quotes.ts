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
    staleTime: 5_000,
    refetchInterval: 30_000, // SSE handles live; REST is a safety net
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
