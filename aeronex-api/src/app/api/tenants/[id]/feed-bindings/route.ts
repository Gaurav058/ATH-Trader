import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { sanitizeFeedProvider, sanitizeTenantFeedBinding } from "@/lib/market-data/provider-governance";
import { resolveMarketDataProviderKey } from "@/lib/market-data/service";
import { isProdStrict, TWELVE_ONLY_PROVIDER_KEY, isProviderAllowedInProd } from "@/lib/runtime-mode";

/**
 * GET /api/tenants/:id/feed-bindings — list feed-provider bindings for this tenant.
 */
export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: [...INFRAOS_READ, ...INFRAOS_WRITE] });
  if (!isCtx(ctx)) return ctx;
  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) return json404("Tenant not found");
  const bindings = await prisma.tenantFeedBinding.findMany({
    where: { tenantId: id },
    include: {
      provider: {
        select: {
          id: true,
          name: true,
          mode: true,
          state: true,
          providerKey: true,
          enabled: true,
          credentialRef: true,
          credentialUpdatedAt: true,
          runtimeConfig: true,
          capabilityFlags: true,
          latencyMs: true,
          uptimePct: true,
          tickDelayMs: true,
          symbols: true,
          qualityScore: true,
          lastConnectionTestAt: true,
          lastConnectionTestStatus: true,
          lastConnectionTestDetail: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return json(bindings.map((binding) => ({
    ...sanitizeTenantFeedBinding(binding),
    provider: sanitizeFeedProvider({
      ...binding.provider,
      providerKey: binding.provider.providerKey ?? resolveMarketDataProviderKey(),
    }),
  })));
}

const NewBinding = z.object({
  providerId: z.string(),
  override: z.string().optional(),
  overridePolicy: z.string().optional(),
  environment: z.enum(["PROD", "STAGE", "DEV"]).optional(),
  isDefault: z.boolean().optional(),
});

export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewBinding.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) return json404("Tenant not found");
  const provider = await prisma.feedProvider.findUnique({ where: { id: parsed.data.providerId } });
  if (!provider) return json404("Feed provider not found");

  const environment = parsed.data.environment ?? "PROD";

  // HARD LOCK: in strict production, only permitted providers (Twelve Data;
  // MT5 connector when `mt5_connector_prod_eligible` is ON) may be bound.
  if (isProdStrict() && environment === "PROD" && !(await isProviderAllowedInProd(provider.providerKey))) {
    return json400(`Production lock: PROD feed-binding must target a permitted provider (default '${TWELVE_ONLY_PROVIDER_KEY}'). Refusing '${provider.providerKey ?? "unknown"}'.`);
  }

  if (parsed.data.isDefault) {
    await prisma.tenantFeedBinding.updateMany({
      where: { tenantId: id, environment, isDefault: true },
      data: { isDefault: false },
    });
  }

  const binding = await prisma.tenantFeedBinding.upsert({
    where: {
      tenantId_providerId_environment: {
        tenantId: id,
        providerId: parsed.data.providerId,
        environment,
      },
    },
    update: {
      override: parsed.data.override ?? null,
      overridePolicy: parsed.data.overridePolicy ?? null,
      isDefault: parsed.data.isDefault ?? false,
    },
    create: {
      tenantId: id,
      providerId: parsed.data.providerId,
      override: parsed.data.override ?? null,
      overridePolicy: parsed.data.overridePolicy ?? null,
      environment,
      isDefault: parsed.data.isDefault ?? false,
    },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Feed provider bound: ${provider.name} → ${tenant.name} (${environment})`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "INFO",
    payload: {
      providerId: provider.id,
      environment,
      isDefault: parsed.data.isDefault ?? false,
      overridePolicy: parsed.data.overridePolicy ?? null,
    },
  });
  return json(sanitizeTenantFeedBinding(binding), { status: 201 });
}
