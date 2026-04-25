import { authorize, json, json403, json404, INFRAOS_WRITE, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

/**
 * POST /api/tenants/:id/lp-bindings/:lpId/retest
 *  — InfraOS for any tenant; Broker only for their own tenant.
 * Reports current LP state in the context of this tenant binding. No fake
 * telemetry — when a live FIX/REST heartbeat is wired, replace inline.
 */
export async function POST(
  req: Request,
  ctxParams: { params: Promise<{ id: string; lpId: string }> },
) {
  const { id, lpId } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;

  if (ctx.realm === "BROKER" && ctx.tenantId !== id) {
    return json403("Tenant scope mismatch");
  }

  const binding = await prisma.tenantLPBinding.findUnique({
    where: { tenantId_lpId: { tenantId: id, lpId } },
    include: { lp: { select: { id: true, name: true, region: true, bridge: true, state: true } } },
  });
  if (!binding) return json404("LP binding not found");

  const testedAt = new Date().toISOString();
  const result = {
    ok: binding.lp.state === "RUNNING",
    status: binding.lp.state,
    detail: `LP ${binding.lp.name} (${binding.lp.bridge}) routePolicy='${binding.routePolicy}' state=${binding.lp.state}. No live FIX/REST heartbeat source wired — reporting persisted state only.`,
    testedAt,
  };

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm === "INFRAOS" ? "InfraOS" : "Broker",
    role: ctx.role,
    action: `Tenant LP binding retest: ${binding.lp.name} for ${id} (${result.status})`,
    targetType: "TENANT",
    targetId: id,
    tenantId: id,
    severity: result.ok ? "INFO" : "WARN",
    payload: {
      bindingId: binding.id,
      lpId,
      routePolicy: binding.routePolicy,
      state: binding.lp.state,
      testedAt,
    },
  });

  return json(result);
}
