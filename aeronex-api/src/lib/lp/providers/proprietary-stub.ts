/**
 * Proprietary LP adapter — stub.
 *
 * Proprietary bridges (vendor SDKs, binary protocols) need bespoke probe
 * implementations. Until an operator wires one up, this adapter declares the
 * provider key as "unsupported" so the connection-test surfaces a clear signal
 * rather than silently reporting healthy.
 */
import type { LpAdapter, LpHealthCheckRequest } from "@/lib/lp/adapter";
import type { LpCapabilityDescription, LpHealthStatus } from "@/lib/lp/types";

const PROVIDER_KEY = "proprietary-stub";

export class ProprietaryStubLpAdapter implements LpAdapter {
  public readonly key = PROVIDER_KEY;

  getCapabilities(): LpCapabilityDescription {
    return {
      providerKey: this.key,
      label: "Proprietary (stub)",
      bridge: "PROPRIETARY",
      supportsHealthCheck: false,
      supportsLiveProbe: false,
    };
  }

  async healthCheck({ runtime }: LpHealthCheckRequest): Promise<LpHealthStatus> {
    return {
      providerKey: this.key,
      status: "unknown",
      checkedAt: new Date().toISOString(),
      latencyMs: null,
      detail: `Proprietary bridge probe is not implemented for provider key '${runtime.providerKey}'. Configure a supported provider key (fix-* or rest-generic) to enable live health checks.`,
      protocolDetail: { unsupported: true, providerKey: runtime.providerKey, bridge: runtime.bridge },
    };
  }
}

export const PROPRIETARY_STUB_PROVIDER_KEY = PROVIDER_KEY;
