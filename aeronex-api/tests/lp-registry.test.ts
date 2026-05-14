import { beforeEach, describe, expect, it } from "vitest";
import {
  _resetLpRegistryForTests,
  getLpAdapter,
  hasLpAdapter,
  listLpAdapters,
  registerLpAdapter,
} from "@/lib/lp/registry";
import { ensureLpRegistry, _resetLpRuntimeInitForTests } from "@/lib/lp/runtime";
import type { LpAdapter } from "@/lib/lp/adapter";

const dummyAdapter: LpAdapter = {
  key: "dummy-test",
  getCapabilities: () => ({
    providerKey: "dummy-test",
    label: "Dummy",
    bridge: "REST",
    supportsHealthCheck: true,
    supportsLiveProbe: false,
  }),
  healthCheck: async () => ({
    providerKey: "dummy-test",
    status: "healthy",
    checkedAt: new Date().toISOString(),
    latencyMs: 0,
    detail: "ok",
  }),
};

beforeEach(() => {
  _resetLpRegistryForTests();
  _resetLpRuntimeInitForTests();
});

describe("LP registry", () => {
  it("register / has / get / list round-trip", () => {
    expect(hasLpAdapter("dummy-test")).toBe(false);
    registerLpAdapter(dummyAdapter);
    expect(hasLpAdapter("dummy-test")).toBe(true);
    expect(getLpAdapter("dummy-test")).toBe(dummyAdapter);
    expect(listLpAdapters().some((c) => c.providerKey === "dummy-test")).toBe(true);
  });

  it("getLpAdapter throws on unknown key", () => {
    expect(() => getLpAdapter("not-real")).toThrowError(/Unknown LP adapter/);
  });
});

describe("ensureLpRegistry()", () => {
  it("seeds all 5 FIX adapters + REST + proprietary on first call", () => {
    ensureLpRegistry();
    for (const key of ["fix-generic", "fix-onezero", "fix-citadel", "fix-truefx", "fix-lmax", "rest-generic", "proprietary-stub"]) {
      expect(hasLpAdapter(key)).toBe(true);
    }
  });

  it("is idempotent — second call does not duplicate", () => {
    ensureLpRegistry();
    const firstCount = listLpAdapters().length;
    ensureLpRegistry();
    expect(listLpAdapters().length).toBe(firstCount);
  });
});
