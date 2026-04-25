import type { ProviderHealthState, ProviderHealthStatus } from "@/lib/market-data/types";

export function evaluateProviderHealth(args: {
  providerKey: string;
  checkedAt?: Date | string;
  latencyMs?: number | null;
  staleAfterMs: number;
  detail?: string;
  degraded?: boolean;
  down?: boolean;
}): ProviderHealthStatus {
  let status: ProviderHealthState = "healthy";
  if (args.down) status = "down";
  else if (args.degraded) status = "degraded";

  return {
    providerKey: args.providerKey,
    status,
    checkedAt: new Date(args.checkedAt ?? new Date()).toISOString(),
    latencyMs: args.latencyMs ?? null,
    staleAfterMs: args.staleAfterMs,
    detail: args.detail,
  };
}