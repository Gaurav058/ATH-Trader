/**
 * LP (Liquidity Provider) shared types.
 *
 * Mirrors `@/lib/market-data/types` in spirit — keeps the LP adapter contract
 * independent of the feed-provider contract, so an LP adapter can express
 * FIX-specific concepts (CompIDs, MsgSeqNum, heartbeat interval) without
 * polluting the market-data surface area.
 */

export type LpBridgeKind = "FIX_4_4" | "FIX_5_0" | "PROPRIETARY" | "REST";

export type LpHealthState = "healthy" | "degraded" | "down" | "unknown";

export type LpRuntimeEnvironment = "PROD" | "STAGE" | "DEV";

export type LpHealthStatus = {
  providerKey: string;
  status: LpHealthState;
  checkedAt: string;
  latencyMs: number | null;
  detail?: string;
  /** Optional protocol-specific diagnostic blob (FIX MsgType seen, REST status code, etc). */
  protocolDetail?: Record<string, unknown> | null;
};

export type LpCapabilityDescription = {
  providerKey: string;
  label: string;
  bridge: LpBridgeKind;
  supportsHealthCheck: boolean;
  /** True when the adapter can actually open a socket / HTTP connection. False = credential-only check. */
  supportsLiveProbe: boolean;
};

/** Default timeout for an LP heartbeat probe (FIX Logon round-trip, REST ping). */
export const DEFAULT_LP_PROBE_TIMEOUT_MS = 5_000;

/** Default FIX HeartBtInt (in seconds) advertised by Logon. */
export const DEFAULT_FIX_HEARTBEAT_SEC = 30;
