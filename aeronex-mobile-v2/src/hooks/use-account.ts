/**
 * useMe — fetch the authenticated user + tenant from /api/me.
 * useAccount — fetch the user's primary account (currently derived from /api/me
 *              via clientAccountId; will become its own endpoint in v0.4).
 * usePositions — open positions for the active account.
 */
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import type { Account, Position } from "@/lib/api-types";

export type MeResp = {
  id: string;
  email: string;
  name: string | null;
  realm: "CLIENT" | "BROKER" | "INFRAOS";
  role: string;
  mustChangePassword: boolean;
  tenantId: string | null;
  tenant: {
    id: string;
    name: string;
    environment?: string;
    lifecycle?: string;
  } | null;
};

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<MeResp>("/api/me"),
    staleTime: 60_000,
  });
}

/**
 * Account summary — until /api/accounts/me ships, we synthesize from /api/me
 * + the watchlist + open positions. v0.4 will replace this with a real call.
 */
export function useAccount(accountId?: string) {
  return useQuery({
    queryKey: ["account", accountId ?? "primary"],
    queryFn: async (): Promise<Account | null> => {
      try {
        const acct = await apiGet<Account>(
          accountId ? `/api/accounts/${accountId}` : "/api/accounts/me",
        );
        return acct;
      } catch {
        return null;
      }
    },
    staleTime: 15_000,
    refetchInterval: 30_000, // keep equity + margin fresh
  });
}

export function usePositions(accountId?: string) {
  return useQuery({
    queryKey: ["positions", accountId ?? "primary"],
    queryFn: () =>
      apiGet<Position[]>(
        accountId ? `/api/positions?accountId=${encodeURIComponent(accountId)}` : "/api/positions",
      ),
    staleTime: 5_000,
    refetchInterval: 10_000, // live-ish P&L
  });
}
