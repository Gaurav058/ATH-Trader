/**
 * LP adapter contract.
 *
 * Each LP adapter (FIX-generic, REST-generic, proprietary stub) implements this
 * interface and is registered via `registerLpAdapter` (see `./registry`).
 *
 * The shape intentionally mirrors `MarketDataProviderAdapter` so the connection-
 * test plumbing reads the same on both sides.
 */
import type {
  LpBridgeKind,
  LpCapabilityDescription,
  LpHealthStatus,
  LpRuntimeEnvironment,
} from "@/lib/lp/types";

export type LpProviderRuntimeContext = {
  lpId: string;
  providerKey: string;
  bridge: LpBridgeKind;
  credentialRef: string | null;
  /** Already-resolved credential value (env / file). Never log this. */
  credentialValue: string | null;
  runtimeConfig: Record<string, unknown> | null;
  environment: LpRuntimeEnvironment;
};

export type LpHealthCheckRequest = {
  runtime: LpProviderRuntimeContext;
};

export interface LpAdapter {
  readonly key: string;
  getCapabilities(): LpCapabilityDescription;
  healthCheck(input: LpHealthCheckRequest): Promise<LpHealthStatus>;
}
