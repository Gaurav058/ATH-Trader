import { DEFAULT_STALE_AFTER_MS, type FreshnessMetadata } from "@/lib/market-data/types";

export function evaluateFreshness(observedAt: Date | string, staleAfterMs: number = DEFAULT_STALE_AFTER_MS): FreshnessMetadata {
  const observed = new Date(observedAt);
  const ageMs = Math.max(0, Date.now() - observed.getTime());
  const status = ageMs > staleAfterMs * 2 ? "expired" : ageMs > staleAfterMs ? "stale" : "fresh";

  return {
    observedAt: observed.toISOString(),
    ageMs,
    staleAfterMs,
    status,
  };
}