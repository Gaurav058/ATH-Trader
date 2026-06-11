/**
 * useCloseTrade   — mutation that closes a trade by id.
 * usePlaceOrder   — mutation that places a market order.
 * useModifyTrade  — mutation that updates SL/TP on an OPEN trade (Phase 5A.3).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiPost, apiPatch } from "@/lib/api-client";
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

/**
 * useModifyTrade — PATCH /api/trades/[id] to update SL/TP on an OPEN
 * trade. Phase 5A.3 — AJ priority. Lets traders adjust stops without
 * closing and re-opening the position.
 *
 * Backend route: aeronex-api/src/app/api/trades/[id]/route.ts (PATCH).
 * Accepts `{ sl?: number|null, tp?: number|null }` payload. Server-side
 * RBAC restricts CLIENT realm to their own trades; OPEN-status gate.
 *
 * Pass `null` to clear a stop; omit the field to leave it unchanged.
 */
export function useModifyTrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ tradeId, sl, tp }: { tradeId: string; sl?: number | null; tp?: number | null }) =>
      apiPatch<{ id: string; sl?: number | null; tp?: number | null }>(
        `/api/trades/${encodeURIComponent(tradeId)}`,
        { sl, tp },
      ),
    onSuccess: () => {
      // Refetch positions so the new SL/TP shows up on the row.
      qc.invalidateQueries({ queryKey: ["positions"] });
      qc.invalidateQueries({ queryKey: ["trades"] });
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
