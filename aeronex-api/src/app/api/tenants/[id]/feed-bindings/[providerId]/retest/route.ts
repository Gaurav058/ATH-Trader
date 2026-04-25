import { authorize, json, json403, json404, INFRAOS_WRITE, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { runProviderConnectionTest } from "@/lib/market-data/connection-test";

/**
 * POST /api/tenants/:id/feed-bindings/:providerId/retest
 *  — InfraOS for any tenant; Broker only for their own tenant.
 * Re-runs the upstream provider connection test in the context of the binding
 * and writes a binding-scoped audit entry. Does not fake telemetry.
 */
export async function POST(
  req: Request,
  ctxParams: { params: Promise<{ id: string; providerId: string }> },
) {
  const { id, providerId } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;

  // Tenant scope guard for BROKER realm
  if (ctx.realm === "BROKER" && ctx.tenantId !== id) {
    return json403("Tenant scope mismatch");
  }

  const binding = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: id, providerId },
    include: { provider: { select: { id: true, name: true, providerKey: true } } },
  });
  if (!binding) return json404("Feed binding not found");

  const result = await runProviderConnectionTest(providerId);

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm === "INFRAOS" ? "InfraOS" : "Broker",
    role: ctx.role,
    action: `Tenant feed binding retest: ${binding.provider.name} for ${id} (${result.status})`,
    targetType: "TENANT",
    targetId: id,
    tenantId: id,
    severity: result.ok ? "INFO" : "WARN",
    payload: {
      bindingId: binding.id,
      providerId,
      providerKey: binding.provider.providerKey,
      environment: binding.environment,
      status: result.status,
      detail: result.detail,
      testedAt: result.testedAt,
    },
  });

  return json(result);
}
