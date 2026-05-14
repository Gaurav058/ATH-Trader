import { describe, expect, it } from "vitest";
import { EventEmitter } from "node:events";
import { FixGenericLpAdapter, type FixSocket } from "@/lib/lp/providers/fix-generic";
import { parseFixMessages, serializeFixMessage } from "@/lib/lp/fix-codec";
import type { LpProviderRuntimeContext } from "@/lib/lp/adapter";

class FakeSocket extends EventEmitter implements FixSocket {
  public destroyed = false;
  public readonly writes: string[] = [];
  write(data: string): boolean {
    this.writes.push(data);
    return true;
  }
  destroy(): void { this.destroyed = true; }
  // Re-typed EventEmitter.on so it satisfies the FixSocket overload set.
  // (EventEmitter.on already returns `this`.)
}

function makeRuntime(overrides: Partial<LpProviderRuntimeContext> = {}): LpProviderRuntimeContext {
  return {
    lpId: "LP-01",
    providerKey: "fix-onezero",
    bridge: "FIX_4_4",
    credentialRef: "env:LP_TEST",
    credentialValue: "supersecret",
    runtimeConfig: {
      host: "fix.example.com",
      port: 9876,
      senderCompId: "AERONEX",
      targetCompId: "ONEZERO",
      heartBtIntSec: 30,
      logonTimeoutMs: 500,
      useTls: false,
    },
    environment: "DEV",
    ...overrides,
  };
}

describe("FixGenericLpAdapter.healthCheck", () => {
  it("reports healthy when counterparty replies with 35=A Logon", async () => {
    const socket = new FakeSocket();
    const adapter = new FixGenericLpAdapter({
      providerKey: "fix-onezero",
      socketFactory: async () => socket,
    });

    const probe = adapter.healthCheck({ runtime: makeRuntime() });

    // Wait for the adapter to write Logon, then push back a counterparty Logon.
    await new Promise((r) => setImmediate(r));
    expect(socket.writes.length).toBeGreaterThan(0);
    const logon = serializeFixMessage({
      beginString: "FIX.4.4",
      body: { "35": "A", "49": "ONEZERO", "56": "AERONEX", "34": "1", "98": "0", "108": "30" },
    });
    socket.emit("data", Buffer.from(logon, "ascii"));

    const result = await probe;
    expect(result.status).toBe("healthy");
    expect(result.detail).toMatch(/Logon ack/);
    expect(result.protocolDetail?.msgType).toBe("A");
    expect(socket.destroyed).toBe(true);
    // Adapter sends a polite Logout (35=5) before destroying.
    const lastWrite = socket.writes[socket.writes.length - 1];
    const parsed = parseFixMessages(lastWrite);
    expect(parsed.messages[0]["35"]).toBe("5");
  });

  it("reports degraded when counterparty sends 35=5 Logout with text", async () => {
    const socket = new FakeSocket();
    const adapter = new FixGenericLpAdapter({
      providerKey: "fix-citadel",
      socketFactory: async () => socket,
    });

    const probe = adapter.healthCheck({ runtime: makeRuntime() });
    await new Promise((r) => setImmediate(r));

    const logout = serializeFixMessage({
      beginString: "FIX.4.4",
      body: { "35": "5", "49": "ONEZERO", "56": "AERONEX", "58": "Bad password" },
    });
    socket.emit("data", Buffer.from(logout, "ascii"));

    const result = await probe;
    expect(result.status).toBe("degraded");
    expect(result.detail).toMatch(/Bad password/);
    expect(result.protocolDetail?.msgType).toBe("5");
  });

  it("reports degraded on Reject (35=3)", async () => {
    const socket = new FakeSocket();
    const adapter = new FixGenericLpAdapter({
      providerKey: "fix-truefx",
      socketFactory: async () => socket,
    });

    const probe = adapter.healthCheck({ runtime: makeRuntime() });
    await new Promise((r) => setImmediate(r));

    const reject = serializeFixMessage({
      beginString: "FIX.4.4",
      body: { "35": "3", "45": "1", "58": "Invalid CompID" },
    });
    socket.emit("data", Buffer.from(reject, "ascii"));

    const result = await probe;
    expect(result.status).toBe("degraded");
    expect(result.detail).toMatch(/Reject/);
    expect(result.protocolDetail?.refSeqNum).toBe("1");
  });

  it("reports down when the socket factory rejects", async () => {
    const adapter = new FixGenericLpAdapter({
      providerKey: "fix-lmax",
      socketFactory: async () => { throw new Error("ECONNREFUSED"); },
    });
    const result = await adapter.healthCheck({ runtime: makeRuntime() });
    expect(result.status).toBe("down");
    expect(result.detail).toMatch(/ECONNREFUSED/);
  });

  it("reports down when Logon round-trip times out", async () => {
    const socket = new FakeSocket();
    const adapter = new FixGenericLpAdapter({
      providerKey: "fix-onezero",
      socketFactory: async () => socket,
    });
    const result = await adapter.healthCheck({
      runtime: makeRuntime({ runtimeConfig: { host: "x", port: 1, senderCompId: "S", targetCompId: "T", logonTimeoutMs: 25 } }),
    });
    expect(result.status).toBe("down");
    expect(result.detail).toMatch(/timed out/);
    expect(result.protocolDetail?.timedOut).toBe(true);
  });

  it("reports down with a clear message when required config is missing", async () => {
    const adapter = new FixGenericLpAdapter({ providerKey: "fix-onezero", socketFactory: async () => { throw new Error("should not reach"); } });
    const result = await adapter.healthCheck({
      runtime: makeRuntime({ runtimeConfig: { /* nothing */ } }),
    });
    expect(result.status).toBe("down");
    expect(result.detail).toMatch(/Missing required FIX runtime config/);
    expect(Array.isArray(result.protocolDetail?.missing)).toBe(true);
  });

  it("uses FIXT.1.1 BeginString when bridge=FIX_5_0", async () => {
    const socket = new FakeSocket();
    const adapter = new FixGenericLpAdapter({
      providerKey: "fix-onezero",
      socketFactory: async () => socket,
    });
    const probe = adapter.healthCheck({ runtime: makeRuntime({ bridge: "FIX_5_0" }) });
    await new Promise((r) => setImmediate(r));
    const sent = socket.writes[0];
    expect(sent.startsWith("8=FIXT.1.1\x01")).toBe(true);
    // tear down so the promise resolves
    const logon = serializeFixMessage({ beginString: "FIXT.1.1", body: { "35": "A" } });
    socket.emit("data", Buffer.from(logon, "ascii"));
    const result = await probe;
    expect(result.status).toBe("healthy");
  });
});
