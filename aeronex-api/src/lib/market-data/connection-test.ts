import { prisma } from "@/lib/prisma";
import { resolveConfiguredMarketDataRuntime, resolveMarketDataProviderKey } from "@/lib/market-data/runtime";

export type ProviderConnectionTestResult = {
  providerId: string;
  providerKey: string | null;
  ok: boolean;
  status: "ok" | "misconfigured" | "unsupported" | "failed";
  detail: string;
  testedAt: string;
};

export async function runProviderConnectionTest(providerId: string): Promise<ProviderConnectionTestResult> {
  const provider = await prisma.feedProvider.findUnique({ where: { id: providerId } });
  if (!provider) {
    return {
      providerId,
      providerKey: null,
      ok: false,
      status: "failed",
      detail: "Feed provider not found",
      testedAt: new Date().toISOString(),
    };
  }

  const providerKey = provider.providerKey ?? resolveMarketDataProviderKey();
  let result: ProviderConnectionTestResult;

  if (!provider.enabled) {
    result = {
      providerId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail: "Provider is disabled",
      testedAt: new Date().toISOString(),
    };
  } else if (!provider.credentialRef && providerKey !== "internal-simulated") {
    result = {
      providerId,
      providerKey,
      ok: false,
      status: "misconfigured",
      detail: "Credential reference is not configured",
      testedAt: new Date().toISOString(),
    };
  } else {
    try {
      const { adapter, runtime } = await resolveConfiguredMarketDataRuntime({ providerId, allowFallback: false });
      const health = await adapter.healthCheck({ runtime });
      result = {
        providerId,
        providerKey,
        ok: health.status !== "down",
        status: health.status === "down" ? "failed" : "ok",
        detail: health.detail ?? `Provider health status: ${health.status}`,
        testedAt: health.checkedAt,
      };
    } catch (error) {
      result = {
        providerId,
        providerKey,
        ok: false,
        status: "unsupported",
        detail: error instanceof Error ? error.message : "Provider adapter unavailable",
        testedAt: new Date().toISOString(),
      };
    }
  }

  await prisma.feedProvider.update({
    where: { id: providerId },
    data: {
      lastConnectionTestAt: new Date(result.testedAt),
      lastConnectionTestStatus: result.status.toUpperCase(),
      lastConnectionTestDetail: result.detail,
    },
  });

  return result;
}