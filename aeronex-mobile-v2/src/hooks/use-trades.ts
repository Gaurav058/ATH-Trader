/**
 * useCloseTrade    — mutation that closes a trade by id.
 * usePlaceOrder    — mutation that places a market order.
 * useModifyTrade   — mutation that updates SL/TP on an OPEN trade (Phase 5A.3).
 * useClosedTrades  — query for the history tab (was MOCK_HISTORY — Phase 5C).
 * usePendingOrders — query for the pending-orders screen (Phase 5C).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, apiPatch } from "@/lib/api-client";
import type { Position, OrderSide } from "@/lib/api-types";

/**
 * Shape returned by `/api/trades?status=...`. Mirrors the Prisma `Trade`
 * row + the `swap` / `grossPnl` enrichment the backend adds for CLOSED.
 * Decimal-typed fields arrive serialised as strings (Prisma quirk) so
 * the consumer coerces with Number() at render time.
 */
export type TradeRow = {
  id: string;
  accountId: string;
  symbol: string;
  side: OrderSide;
  type?: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
  volume: string | number;
  openPrice: string | number;
  closePrice?: string | number | null;
  sl?: string | number | null;
  tp?: string | number | null;
  pnl?: string | number | null;
  swap?: number;
  grossPnl?: number;
  // Set by the OPEN-trade enrichment we added in Phase 5A.
  currentPrice?: number;
  status: "OPEN" | "PENDING" | "CLOSED" | "CANCELED";
  openedAt: string;
  closedAt?: string | null;
};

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

/**
 * useClosedTrades — list of CLOSED trades for the history screen.
 *
 * Phase 5C — replaces the previous MOCK_HISTORY hardcode. Hits
 * /api/trades?status=CLOSED which CLIENT-realm-scopes to trades owned
 * by the authenticated user's client (server-side RBAC).
 */
export function useClosedTrades(opts?: { limit?: number }) {
  const limit = opts?.limit ?? 100;
  return useQuery({
    queryKey: ["trades", "closed", limit],
    queryFn: () => apiGet<TradeRow[]>(`/api/trades?status=CLOSED&limit=${limit}`),
    staleTime: 30_000,
    refetchOnMount: "always",
    refetchOnReconnect: true,
  });
}

/**
 * usePendingOrders — list of PENDING orders (limit / stop / stop-limit).
 *
 * Phase 5C — new view; previously mobile had no way to see pending orders.
 */
export function usePendingOrders(opts?: { accountId?: string }) {
  const q = opts?.accountId ? `&accountId=${encodeURIComponent(opts.accountId)}` : "";
  return useQuery({
    queryKey: ["trades", "pending", opts?.accountId ?? "all"],
    queryFn: () => apiGet<TradeRow[]>(`/api/trades?status=PENDING${q}`),
    staleTime: 10_000,
    refetchInterval: 30_000,
    refetchOnMount: "always",
    refetchOnReconnect: true,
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
