/**
 * useTransactions — list the authenticated user's ledger rows from
 * /api/transactions (Phase 5A.2 — GS priority).
 *
 * Backend route: aeronex-api/src/app/api/transactions/route.ts
 *   query params: accountId, kind, from, to, limit
 *   returns:      prisma.transaction rows with nested account+client
 *
 * Mobile uses the CLIENT realm so the backend auto-restricts to accounts
 * owned by ctx.email — no extra account filter is needed unless the user
 * has multiple accounts and wants to scope.
 */
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";

export type TransactionKind =
  | "DEPOSIT"
  | "WITHDRAWAL"
  | "TRANSFER_IN"
  | "TRANSFER_OUT"
  | "CREDIT_ADJUSTMENT"
  | "FEE"
  | "TRADE_PNL";

export type TransactionRow = {
  id: string;
  tenantId?: string;
  accountId: string;
  kind: TransactionKind;
  // Prisma Decimal serialised as string; we coerce in the screen.
  amount: string | number;
  currency?: string;
  status?: string;
  reference?: string | null;
  note?: string | null;
  createdAt: string;
  completedAt?: string | null;
  account?: {
    id: string;
    currency: string;
    client?: { id: string; name: string } | null;
  } | null;
};

export function useTransactions(opts?: {
  accountId?: string;
  kind?: TransactionKind;
  limit?: number;
}) {
  const params = new URLSearchParams();
  if (opts?.accountId) params.set("accountId", opts.accountId);
  if (opts?.kind) params.set("kind", opts.kind);
  params.set("limit", String(opts?.limit ?? 200));
  const qs = params.toString();
  const path = `/api/transactions?${qs}`;
  return useQuery({
    queryKey: ["transactions", opts?.accountId ?? "all", opts?.kind ?? "all", opts?.limit ?? 200],
    queryFn: () => apiGet<TransactionRow[]>(path),
    // Ledger entries are append-only and slow-changing. 60s is plenty.
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnReconnect: true,
  });
}
