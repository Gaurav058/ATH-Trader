/**
 * useMyKyc — current KYC tier + submission history for the authenticated
 * client (Phase 5C — replaces MOCK_KYC_STATUS on the Profile tab).
 *
 * Backend: /api/me/kyc (CLIENT realm). Returns
 *   { clientId, tier, note, submissions: [...] }
 * where `tier` is one of "NONE" | "BASIC" | "FULL" (plus PENDING /
 * REJECTED variants if present).
 */
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import type { KycStatus } from "@/lib/api-types";

export type MyKycResponse = {
  clientId: string;
  tier: KycStatus;
  note?: string | null;
  submissions?: Array<{
    id: string;
    tierRequested: "BASIC" | "FULL";
    status: "PENDING" | "APPROVED" | "REJECTED";
    createdAt: string;
    reviewedAt?: string | null;
  }>;
};

export function useMyKyc() {
  return useQuery({
    queryKey: ["me", "kyc"],
    queryFn: () => apiGet<MyKycResponse>("/api/me/kyc"),
    // KYC tier rarely changes within a session — 5 minutes is plenty.
    staleTime: 5 * 60_000,
    refetchOnMount: "always",
    refetchOnReconnect: true,
    // Don't crash the profile screen if the endpoint 404s (eg user has no
    // linked Client row) — fall through to `undefined` and let the UI
    // render "—" or fallback.
    retry: false,
  });
}
