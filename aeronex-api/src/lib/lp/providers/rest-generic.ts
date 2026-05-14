/**
 * Generic REST LP adapter — connection-test only.
 *
 * Pings a configured `pingUrl` (GET) with the credential supplied either as
 * a Bearer token or as Basic auth (depending on runtimeConfig.authScheme).
 *
 * Used for REST-bridge LPs that don't speak FIX.
 */
import type {
  LpAdapter,
  LpHealthCheckRequest,
  LpProviderRuntimeContext,
} from "@/lib/lp/adapter";
import {
  DEFAULT_LP_PROBE_TIMEOUT_MS,
  type LpCapabilityDescription,
  type LpHealthStatus,
} from "@/lib/lp/types";

const DEFAULT_PROVIDER_KEY = "rest-generic";

type RestRuntimeConfig = {
  pingUrl: string | null;
  method: "GET" | "HEAD" | "POST";
  authScheme: "bearer" | "basic" | "header" | "none";
  authHeaderName: string;
  expectStatus: number[];
  timeoutMs: number;
  bodyKind: "none" | "json-empty";
};

function readRestRuntimeConfig(runtime: LpProviderRuntimeContext): RestRuntimeConfig {
  const cfg = runtime.runtimeConfig ?? {};
  const method = (() => {
    const raw = typeof cfg.method === "string" ? cfg.method.toUpperCase() : "GET";
    return raw === "HEAD" || raw === "POST" || raw === "GET" ? raw : "GET";
  })();
  const authScheme = (() => {
    const raw = typeof cfg.authScheme === "string" ? cfg.authScheme.toLowerCase() : "bearer";
    return raw === "basic" || raw === "header" || raw === "none" || raw === "bearer" ? raw : "bearer";
  })();
  const expectStatusRaw = Array.isArray(cfg.expectStatus) ? cfg.expectStatus : [200, 204];
  const expectStatus = expectStatusRaw
    .map((v) => (typeof v === "number" ? v : Number(v)))
    .filter((v) => Number.isFinite(v) && v >= 100 && v < 600);
  return {
    pingUrl: typeof cfg.pingUrl === "string" && cfg.pingUrl.trim() ? cfg.pingUrl.trim() : null,
    method: method as RestRuntimeConfig["method"],
    authScheme: authScheme as RestRuntimeConfig["authScheme"],
    authHeaderName: typeof cfg.authHeaderName === "string" && cfg.authHeaderName.trim()
      ? cfg.authHeaderName.trim() : "X-Api-Key",
    expectStatus: expectStatus.length > 0 ? expectStatus : [200, 204],
    timeoutMs: typeof cfg.timeoutMs === "number" && Number.isFinite(cfg.timeoutMs)
      ? cfg.timeoutMs : DEFAULT_LP_PROBE_TIMEOUT_MS,
    bodyKind: cfg.bodyKind === "json-empty" ? "json-empty" : "none",
  };
}

export class RestGenericLpAdapter implements LpAdapter {
  public readonly key = DEFAULT_PROVIDER_KEY;
  private readonly label = "REST (generic)";

  getCapabilities(): LpCapabilityDescription {
    return {
      providerKey: this.key,
      label: this.label,
      bridge: "REST",
      supportsHealthCheck: true,
      supportsLiveProbe: true,
    };
  }

  async healthCheck({ runtime }: LpHealthCheckRequest): Promise<LpHealthStatus> {
    const startedAt = Date.now();
    const cfg = readRestRuntimeConfig(runtime);
    const missing: string[] = [];
    if (!cfg.pingUrl) missing.push("pingUrl");
    if (cfg.authScheme !== "none" && !runtime.credentialValue) missing.push("credentialValue");
    if (missing.length > 0) {
      return {
        providerKey: this.key,
        status: "down",
        checkedAt: new Date().toISOString(),
        latencyMs: null,
        detail: `Missing required REST runtime config: ${missing.join(", ")}`,
        protocolDetail: { missing },
      };
    }

    const headers: Record<string, string> = { Accept: "application/json" };
    const credential = runtime.credentialValue ?? "";
    if (cfg.authScheme === "bearer") {
      headers.Authorization = `Bearer ${credential}`;
    } else if (cfg.authScheme === "basic") {
      headers.Authorization = `Basic ${Buffer.from(credential, "utf8").toString("base64")}`;
    } else if (cfg.authScheme === "header") {
      headers[cfg.authHeaderName] = credential;
    }
    if (cfg.bodyKind === "json-empty") {
      headers["Content-Type"] = "application/json";
    }

    const abortController = new AbortController();
    const abortTimer = setTimeout(() => abortController.abort(), cfg.timeoutMs);

    try {
      const response = await fetch(cfg.pingUrl!, {
        method: cfg.method,
        headers,
        body: cfg.bodyKind === "json-empty" && cfg.method !== "GET" && cfg.method !== "HEAD" ? "{}" : undefined,
        signal: abortController.signal,
      });
      const latencyMs = Date.now() - startedAt;
      if (cfg.expectStatus.includes(response.status)) {
        return {
          providerKey: this.key,
          status: "healthy",
          checkedAt: new Date().toISOString(),
          latencyMs,
          detail: `REST ping ${cfg.method} ${cfg.pingUrl} → ${response.status}`,
          protocolDetail: { status: response.status, method: cfg.method, url: cfg.pingUrl },
        };
      }
      return {
        providerKey: this.key,
        status: response.status >= 500 ? "down" : "degraded",
        checkedAt: new Date().toISOString(),
        latencyMs,
        detail: `Unexpected status ${response.status} from ${cfg.pingUrl}`,
        protocolDetail: { status: response.status, expected: cfg.expectStatus, method: cfg.method, url: cfg.pingUrl },
      };
    } catch (err) {
      const aborted = err instanceof Error && err.name === "AbortError";
      return {
        providerKey: this.key,
        status: "down",
        checkedAt: new Date().toISOString(),
        latencyMs: aborted ? cfg.timeoutMs : Date.now() - startedAt,
        detail: aborted
          ? `REST ping aborted after ${cfg.timeoutMs}ms`
          : err instanceof Error ? `REST ping failed: ${err.message}` : "REST ping failed",
        protocolDetail: { aborted, url: cfg.pingUrl },
      };
    } finally {
      clearTimeout(abortTimer);
    }
  }
}

export const REST_GENERIC_PROVIDER_KEY = DEFAULT_PROVIDER_KEY;
