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
      /** REQUIRED. The Prisma `Account.id` (NOT the human "code"). Pulled from
       *  useAccount().data.id on the caller. Backend NewTrade schema rejects
       *  the request with "Required" if this is missing. */
      accountId: string;
      symbol: string;
      side: OrderSide;
      /** Defaults to MARKET on the backend if omitted; pass explicitly for
       *  LIMIT/STOP so the matching `price` field is required. */
      type?: "MARKET" | "LIMIT" | "STOP";
      volume: number;
      /** Limit / stop price. Required when `type` is LIMIT or STOP. */
      price?: number;
      sl?: number;
      tp?: number;
    }) => apiPost<{ id: string }>("/api/trades", args),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["positions"] });
      qc.invalidateQueries({ queryKey: ["account"] });
    },
  });
}
