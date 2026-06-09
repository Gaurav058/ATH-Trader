/**
 * useCloseTrade — mutation that closes a trade by id.
 * usePlaceOrder — mutation that places a market order.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiPost } from "@/lib/api-client";
import type { Position, OrderSide } from "@/lib/api-types";

export function useCloseTrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tradeId, closePrice }: { tradeId: string; closePrice?: number }) =>
      apiPost<Position>("/api/trades/close", { tradeId, closePrice }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["positions"] });
      qc.invalidateQueries({ queryKey: ["account"] });
    },
  });
}

export function usePlaceOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      symbol: string;
      side: OrderSide;
      volume: number;
      sl?: number;
      tp?: number;
    }) => apiPost<{ id: string }>("/api/trades", args),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["positions"] });
      qc.invalidateQueries({ queryKey: ["account"] });
    },
  });
}
