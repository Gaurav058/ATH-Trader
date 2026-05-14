import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RestGenericLpAdapter } from "@/lib/lp/providers/rest-generic";
import { ProprietaryStubLpAdapter } from "@/lib/lp/providers/proprietary-stub";
import type { LpProviderRuntimeContext } from "@/lib/lp/adapter";

function makeRuntime(overrides: Partial<LpProviderRuntimeContext> = {}): LpProviderRuntimeContext {
  return {
    lpId: "LP-REST-1",
    providerKey: "rest-generic",
    bridge: "REST",
    credentialRef: "env:LP_TEST",
    credentialValue: "token-xyz",
    runtimeConfig: {
      pingUrl: "https://lp.example.com/ping",
      method: "GET",
      authScheme: "bearer",
      expectStatus: [200],
      timeoutMs: 250,
    },
    environment: "DEV",
    ...overrides,
  };
}

let fetchSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, "fetch") as unknown as ReturnType<typeof vi.spyOn>;
});
afterEach(() => {
  fetchSpy.mockRestore();
  vi.restoreAllMocks();
});

describe("RestGenericLpAdapter.healthCheck", () => {
  it("returns healthy when ping URL responds with an expected status", async () => {
    fetchSpy.mockResolvedValue(new Response(null, { status: 200 }) as unknown as Response);
    const adapter = new RestGenericLpAdapter();
    const result = await adapter.healthCheck({ runtime: makeRuntime() });
    expect(result.status).toBe("healthy");
    expect(result.detail).toMatch(/→ 200/);
    expect(fetchSpy).toHaveBeenCalledOnce();
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token-xyz");
  });

  it("emits Basic auth when authScheme=basic", async () => {
    fetchSpy.mockResolvedValue(new Response(null, { status: 204 }) as unknown as Response);
    const adapter = new RestGenericLpAdapter();
    await adapter.healthCheck({
      runtime: makeRuntime({
        credentialValue: "user:pass",
        runtimeConfig: { pingUrl: "https://h/p", authScheme: "basic", expectStatus: [204] },
      }),
    });
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from("user:pass").toString("base64")}`,
    );
  });

  it("emits a custom header when authScheme=header", async () => {
    fetchSpy.mockResolvedValue(new Response(null, { status: 200 }) as unknown as Response);
    const adapter = new RestGenericLpAdapter();
    await adapter.healthCheck({
      runtime: makeRuntime({
        runtimeConfig: { pingUrl: "https://h/p", authScheme: "header", authHeaderName: "X-LP-Key", expectStatus: [200] },
      }),
    });
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["X-LP-Key"]).toBe("token-xyz");
  });

  it("treats 4xx as degraded and 5xx as down", async () => {
    const adapter = new RestGenericLpAdapter();

    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 401 }) as unknown as Response);
    const r1 = await adapter.healthCheck({ runtime: makeRuntime() });
    expect(r1.status).toBe("degraded");

    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 503 }) as unknown as Response);
    const r2 = await adapter.healthCheck({ runtime: makeRuntime() });
    expect(r2.status).toBe("down");
  });

  it("reports down when pingUrl is missing", async () => {
    const adapter = new RestGenericLpAdapter();
    const result = await adapter.healthCheck({ runtime: makeRuntime({ runtimeConfig: {} }) });
    expect(result.status).toBe("down");
    expect(result.detail).toMatch(/Missing required REST runtime config/);
  });

  it("reports down when fetch throws", async () => {
    fetchSpy.mockRejectedValue(new Error("getaddrinfo ENOTFOUND"));
    const adapter = new RestGenericLpAdapter();
    const result = await adapter.healthCheck({ runtime: makeRuntime() });
    expect(result.status).toBe("down");
    expect(result.detail).toMatch(/ENOTFOUND/);
  });

  it("supports authScheme=none with no credentialValue", async () => {
    fetchSpy.mockResolvedValue(new Response(null, { status: 200 }) as unknown as Response);
    const adapter = new RestGenericLpAdapter();
    const result = await adapter.healthCheck({
      runtime: makeRuntime({
        credentialValue: null,
        runtimeConfig: { pingUrl: "https://public-lp.example.com/ping", authScheme: "none", expectStatus: [200] },
      }),
    });
    expect(result.status).toBe("healthy");
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

describe("ProprietaryStubLpAdapter.healthCheck", () => {
  it("returns status=unknown with an explanatory detail", async () => {
    const adapter = new ProprietaryStubLpAdapter();
    const result = await adapter.healthCheck({
      runtime: makeRuntime({ providerKey: "proprietary-stub", bridge: "PROPRIETARY" }),
    });
    expect(result.status).toBe("unknown");
    expect(result.detail).toMatch(/Proprietary bridge probe is not implemented/);
    expect(result.protocolDetail?.unsupported).toBe(true);
  });
});
