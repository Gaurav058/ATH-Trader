/**
 * useNotices — broker/tenant notices feed for the authenticated user
 * (Phase 5C — replaces the gap from the residual-gaps audit).
 *
 * Backend: GET /api/notices (CLIENT realm OK). Returns
 *   prisma.notice rows filtered to the user's tenant, ordered by
 *   publishedAt desc. Includes `severity` (INFO/WARN/CRIT), `title`,
 *   `body`, `publishedAt`, and an optional `expiresAt`.
 */
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";

export type NoticeRow = {
  id: string;
  tenantId: string;
  title: string;
  body: string;
  severity: "INFO" | "WARN" | "CRIT";
  publishedAt: string;
  expiresAt?: string | null;
  tenant?: { id: string; name: string } | null;
};

export function useNotices() {
  return useQuery({
    queryKey: ["notices"],
    queryFn: () => apiGet<NoticeRow[]>("/api/notices"),
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnReconnect: true,
    retry: false,
  });
}
