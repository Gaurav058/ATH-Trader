import { authorize, json, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { sanitizeFeedProvider } from "@/lib/market-data/provider-governance";
import { ensureMarketDataRegistry, resolveMarketDataProviderKey } from "@/lib/market-data/service";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  ensureMarketDataRegistry();
  const providers = await prisma.feedProvider.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      enabled: true,
      mode: true,
      latencyMs: true,
      uptimePct: true,
      tickDelayMs: true,
      symbols: true,
      state: true,
      qualityScore: true,
      providerKey: true,
      credentialRef: true,
      credentialUpdatedAt: true,
      runtimeConfig: true,
      capabilityFlags: true,
      lastConnectionTestAt: true,
      lastConnectionTestStatus: true,
      lastConnectionTestDetail: true,
    },
  });
  return json(providers.map((provider) => sanitizeFeedProvider({
    ...provider,
    providerKey: provider.providerKey ?? resolveMarketDataProviderKey(),
  })));
}
