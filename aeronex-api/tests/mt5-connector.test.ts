import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Mt5ConnectorMarketDataAdapter,
  Mt5ConnectorConfigBlockedError,
  MT5_CONNECTOR_PROVIDER_KEY,
  describeConfigState,
} from "@/lib/market-data/providers/mt5-connector";
import type { MarketDataProviderRuntimeContext } from "@/lib/market-data/adapter";

function makeRuntime(overrides: Partial<MarketDataProviderRuntimeContext> = {}): MarketDataProviderRuntimeContext {
  return {
    providerId: "fp-mt5-1",
    providerKey: MT5_CONNECTOR_PROVIDER_KEY,
    credentialRef: null,
    credentialValue: "test-token",
    runtimeConfig: { baseUrl: "http://mt5.local:9000", staleAfterMs: 5_000, requestTimeoutMs: 1_000 },
    tenantId: null,
    environment: "DEV",
    ...overrides,
  };
}

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

let fetchSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, "fetch") as unknown as ReturnType<typeof vi.spyOn>;
  delete process.env.MT5_CONNECTOR_BASE_URL;
  delete process.env.MT5_CONNECTOR_TOKEN;
});

afterEach(() => {
  fetchSpy.mockRestore();
  vi.restoreAllMocks();
});

describe("Mt5ConnectorMarketDataAdapter", () => {
  it("declares mt5-connector capabilities mirroring the adapter contract", () => {
    const adapter = new Mt5ConnectorMarketDataAdapter();
    const caps = adapter.getCapabilities();
    expect(adapter.key).toBe("mt5-connector");
    expect(caps.providerKey).toBe("mt5-connector");
    expect(caps.label).toBe("MT5 Connector");
    expect(caps.supportsQuotes).toBe(true);
    expect(caps.supportsOHLC).toBe(true);
    expect(caps.supportsSymbolLookup).toBe(true);
    expect(caps.supportsHealthCheck).toBe(true);
    expect(caps.supportsStreaming).toBe(false);
    expect(caps.supportedIntervals).toContain("1m");
    expect(caps.supportedIntervals).toContain("1d");
  });

  it("describeConfigState reports config-blocked when both baseUrl and token are missing", () => {
    const runtime = makeRuntime({ credentialValue: null, runtimeConfig: null });
    const state = describeConfigState(runtime);
    expect(state.state).toBe("config-blocked");
    expect(state.missing.sort()).toEqual(["baseUrl", "token"]);
  });

  it("describeConfigState falls back to environment variables when runtime config is empty", () => {
    process.env.MT5_CONNECTOR_BASE_URL = "http://mt5.example.com";
    process.env.MT5_CONNECTOR_TOKEN = "env-token";
    const runtime = makeRuntime({ credentialValue: null, runtimeConfig: null });
    expect(describeConfigState(runtime).state).toBe("ready");
  });

  it("healthCheck returns down state without calling fetch when config is blocked", async () => {
    const adapter = new Mt5ConnectorMarketDataAdapter();
    const runtime = makeRuntime({ credentialValue: null, runtimeConfig: null });
    const health = await adapter.healthCheck({ runtime });
    expect(health.status).toBe("down");
    expect(health.detail).toMatch(/config-blocked/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("healthCheck returns healthy when probe responds with a symbol", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ symbol: "EURUSD", bid: 1.07, ask: 1.0702 }));
    const adapter = new Mt5ConnectorMarketDataAdapter();
    const health = await adapter.healthCheck({ runtime: makeRuntime() });
    expect(health.status).toBe("healthy");
    expect(health.detail).toMatch(/EURUSD/);
    expect(fetchSpy).toHaveBeenCalledOnce();
    const url = (fetchSpy.mock.calls[0]![0] as string);
    expect(url).toContain("/quote");
    expect(url).toContain("symbol=EURUSD");
  });

  it("healthCheck returns down on transport failure", async () => {
    fetchSpy.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    const adapter = new Mt5ConnectorMarketDataAdapter();
    const health = await adapter.healthCheck({ runtime: makeRuntime() });
    expect(health.status).toBe("down");
    expect(health.detail).toMatch(/ECONNREFUSED/);
  });

  it("getLatestQuotes normalizes provider response and sends bearer token", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        symbol: "EURUSD",
        bid: "1.0700",
        ask: "1.0702",
        last: "1.0701",
        high: "1.0750",
        low: "1.0680",
        timestamp: "2026-04-25T12:00:00Z",
      }),
    );
    const adapter = new Mt5ConnectorMarketDataAdapter();
    const env = await adapter.getLatestQuotes({ symbols: ["EURUSD"], runtime: makeRuntime() });
    expect(env.quotes).toHaveLength(1);
    expect(env.quotes[0]!.symbol).toBe("EURUSD");
    expect(env.quotes[0]!.providerKey).toBe("mt5-connector");
    expect(env.quotes[0]!.last).toBeCloseTo(1.0701, 4);
    expect(env.health.status).toBe("healthy");
    const init = fetchSpy.mock.calls[0]![1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer test-token");
  });

  it("getLatestQuotes flags down/config-blocked when adapter has no token or baseUrl", async () => {
    const adapter = new Mt5ConnectorMarketDataAdapter();
    const env = await adapter.getLatestQuotes({
      symbols: ["EURUSD"],
      runtime: makeRuntime({ credentialValue: null, runtimeConfig: null }),
    });
    expect(env.quotes).toHaveLength(0);
    expect(env.health.status).toBe("down");
    expect(env.health.detail).toMatch(/config-blocked/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("getOHLC normalizes returned bars and maps the interval token", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        symbol: "EURUSD",
        interval: "M1",
        bars: [
          { t: "2026-04-25T11:58:00Z", o: 1.07, h: 1.0705, l: 1.0698, c: 1.0702, v: 100 },
          { t: "2026-04-25T11:59:00Z", o: 1.0702, h: 1.0708, l: 1.07, c: 1.0707, v: 120 },
        ],
      }),
    );
    const adapter = new Mt5ConnectorMarketDataAdapter();
    const env = await adapter.getOHLC({ symbol: "EURUSD", interval: "1m", limit: 2, runtime: makeRuntime() });
    expect(env.series.bars).toHaveLength(2);
    expect(env.series.symbol).toBe("EURUSD");
    expect(env.health.status).toBe("healthy");
    const url = fetchSpy.mock.calls[0]![0] as string;
    expect(url).toContain("interval=M1");
    expect(url).toContain("limit=2");
  });

  it("getOHLC throws when provider returns no bars", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ symbol: "EURUSD", interval: "M1", bars: [] }));
    const adapter = new Mt5ConnectorMarketDataAdapter();
    await expect(
      adapter.getOHLC({ symbol: "EURUSD", interval: "1m", limit: 10, runtime: makeRuntime() }),
    ).rejects.toThrow(/No OHLC data/);
  });

  it("getOHLC raises Mt5ConnectorConfigBlockedError when baseUrl and token are missing", async () => {
    const adapter = new Mt5ConnectorMarketDataAdapter();
    await expect(
      adapter.getOHLC({
        symbol: "EURUSD",
        interval: "1m",
        limit: 10,
        runtime: makeRuntime({ credentialValue: null, runtimeConfig: null }),
      }),
    ).rejects.toBeInstanceOf(Mt5ConnectorConfigBlockedError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("MT5 connector negative law (mt5_connector_prod_eligible)", () => {
  it("describeConfigState requires explicit configuration before MT5 can be considered ready", () => {
    // Default state: no env, no runtime config → never ready, can never satisfy a prod gate.
    const runtime = makeRuntime({ credentialValue: null, runtimeConfig: null });
    expect(describeConfigState(runtime).state).toBe("config-blocked");
  });
});
