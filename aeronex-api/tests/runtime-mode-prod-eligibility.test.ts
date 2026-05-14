import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => {
  return {
    prisma: {
      systemConfig: {
        findFirst: vi.fn(),
      },
    },
  };
});

import { prisma } from "@/lib/prisma";
import { isProviderAllowedInProd } from "@/lib/runtime-mode";

const findFirst = prisma.systemConfig.findFirst as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  findFirst.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("isProviderAllowedInProd — twelve-only law (async)", () => {
  it("permits twelve-data without consulting SystemConfig", async () => {
    const allowed = await isProviderAllowedInProd("twelve-data");
    expect(allowed).toBe(true);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("rejects internal-simulated regardless of switch state", async () => {
    expect(await isProviderAllowedInProd("internal-simulated")).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("rejects unknown providers", async () => {
    expect(await isProviderAllowedInProd("acme-feed")).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("rejects mt5-connector when mt5_connector_prod_eligible is OFF (default)", async () => {
    findFirst.mockResolvedValueOnce(null); // no row → fallback false
    const allowed = await isProviderAllowedInProd("mt5-connector");
    expect(allowed).toBe(false);
    expect(findFirst).toHaveBeenCalledOnce();
  });

  it("rejects mt5-connector when switch row value is literally 'false'", async () => {
    findFirst.mockResolvedValueOnce({ value: "false" });
    expect(await isProviderAllowedInProd("mt5-connector")).toBe(false);
  });

  it("permits mt5-connector when mt5_connector_prod_eligible is ON", async () => {
    findFirst.mockResolvedValueOnce({ value: "true" });
    const allowed = await isProviderAllowedInProd("mt5-connector");
    expect(allowed).toBe(true);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ key: "mt5_connector_prod_eligible", tenantId: null }),
      }),
    );
  });

  it("falls back to false on DB error (fail-closed)", async () => {
    findFirst.mockRejectedValueOnce(new Error("connection lost"));
    expect(await isProviderAllowedInProd("mt5-connector")).toBe(false);
  });

  it("returns null/undefined provider keys as not allowed", async () => {
    expect(await isProviderAllowedInProd(null)).toBe(false);
    expect(await isProviderAllowedInProd(undefined)).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
