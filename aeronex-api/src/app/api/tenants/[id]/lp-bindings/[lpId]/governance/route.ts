import { authorize, json, json400, json403, json404, INFRAOS_WRITE, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

const GovernancePatch = z.object({
  isActive: z.boolean().optional(),
  disabledReason: z.string().max(280).nullable().optional(),
}).refine((v) => v.isActive !== undefined || v.disabledReason !== undefined, {
  message: "Provide at least one of: isActive, disabledReason",
});

/**
 * PATCH /api/tenants/:id/lp-bindings/:lpId/governance
 *   — Soft-toggle for a tenant LP binding (isActive + disabledReason).
 *   — InfraOS for any tenant; Broker only for their own tenant.
 *   — Separate from the main PATCH on the parent route, which handles routePolicy.
 *     Kept here intentionally to preserve the existing PATCH byte-identical.
 *   — Never returns LP credential refs.
 */
export async function PATCH(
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
    return json403("Cross-tenant access denied");
  }

  const parsed = GovernancePatch.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.tenantLPBinding.findUnique({
    where: { tenantId_lpId: { tenantId: id, lpId } },
  });
  if (!existing) return json404("LP binding not found");

  const isDisabling = parsed.data.isActive === false;
  const isEnabling  = parsed.data.isActive === true;

  const next = await prisma.tenantLPBinding.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      ...(parsed.data.disabledReason !== undefined ? { disabledReason: parsed.data.disabledReason } : {}),
      lastChangedBy: ctx.userId,
      lastChangedAt: new Date(),
    },
    select: {
      id: true, tenantId: true, lpId: true, routePolicy: true,
      isActive: true, disabledReason: true,
      lastChangedBy: true, lastChangedAt: true,
      lastRetestAt: true, lastRetestStatus: true, lastRetestDetail: true,
      createdAt: true,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm === "INFRAOS" ? "InfraOS" : "Broker",
    role: ctx.role,
    action: isDisabling
      ? `LP binding disabled: ${lpId} on ${id}${parsed.data.disabledReason ? ` (reason: ${parsed.data.disabledReason})` : ""}`
      : isEnabling
      ? `LP binding enabled: ${lpId} on ${id}`
      : `LP binding governance updated: ${lpId} on ${id}`,
    targetType: "TENANT_LP_BINDING",
    targetId: existing.id,
    tenantId: id,
    severity: isDisabling ? "WARN" : "INFO",
    payload: { isActive: parsed.data.isActive, disabledReason: parsed.data.disabledReason ?? null },
  });

  return json(next);
}
