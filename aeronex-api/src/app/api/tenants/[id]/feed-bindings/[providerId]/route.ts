import { authorize, json, json400, json403, json404, INFRAOS_WRITE, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { isProdStrict, TWELVE_ONLY_PROVIDER_KEY } from "@/lib/runtime-mode";
import { z } from "zod";

const GovernancePatch = z.object({
  isActive: z.boolean().optional(),
  disabledReason: z.string().max(280).nullable().optional(),
}).refine((v) => v.isActive !== undefined || v.disabledReason !== undefined, {
  message: "Provide at least one of: isActive, disabledReason",
});

export async function DELETE(req: Request, ctxParams: { params: Promise<{ id: string; providerId: string }> }) {
  const { id, providerId } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const existing = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: id, providerId },
    include: { provider: { select: { providerKey: true } } },
  });
  if (!existing) return json404("Binding not found");

  // HARD LOCK: in strict production, refuse to delete the Twelve Data PROD binding
  // if it is the only PROD binding left — tenant would be stranded without a feed.
  if (isProdStrict() && existing.environment === "PROD" && existing.provider?.providerKey === TWELVE_ONLY_PROVIDER_KEY) {
    const remainingProd = await prisma.tenantFeedBinding.count({
      where: { tenantId: id, environment: "PROD", providerId: { not: providerId } },
    });
    if (remainingProd === 0) {
      return json400(`Production lock: refusing to delete the last PROD Twelve Data binding for tenant ${id}.`);
    }
  }

  await prisma.tenantFeedBinding.deleteMany({ where: { tenantId: id, providerId } });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Feed binding removed: ${providerId} from ${id}`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "WARN",
  });
  return json({ ok: true });
}

/**
 * Governance soft-toggle for a tenant feed-binding.
 * Adds NEW behaviour only — leaves DELETE handler above untouched.
 * Allowed realms:
 *   - INFRAOS PROVIDER_ADMIN: any tenant
 *   - BROKER  BROKER_ADMIN  : only their own tenant
 * Never returns provider credential refs.
 */
export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string; providerId: string }> }) {
  const { id, providerId } = await ctxParams.params;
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

  const existing = await prisma.tenantFeedBinding.findFirst({
    where: { tenantId: id, providerId },
    include: { provider: { select: { providerKey: true } } },
  });
  if (!existing) return json404("Binding not found");

  // HARD LOCK: in strict production, refuse to soft-disable the Twelve Data PROD binding
  // if it is the only ACTIVE PROD binding left — tenant would lose its market data.
  if (
    isProdStrict() &&
    parsed.data.isActive === false &&
    existing.environment === "PROD" &&
    existing.provider?.providerKey === TWELVE_ONLY_PROVIDER_KEY
  ) {
    const remainingActive = await prisma.tenantFeedBinding.count({
      where: { tenantId: id, environment: "PROD", isActive: true, providerId: { not: providerId } },
    });
    if (remainingActive === 0) {
      return json400(`Production lock: refusing to disable the last active PROD Twelve Data binding for tenant ${id}.`);
    }
  }

  const isDisabling = parsed.data.isActive === false;
  const isEnabling  = parsed.data.isActive === true;

  const next = await prisma.tenantFeedBinding.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      ...(parsed.data.disabledReason !== undefined ? { disabledReason: parsed.data.disabledReason } : {}),
      lastChangedBy: ctx.userId,
      lastChangedAt: new Date(),
    },
    select: {
      id: true, tenantId: true, providerId: true, environment: true,
      isDefault: true, isActive: true, disabledReason: true,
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
      ? `Feed binding disabled: ${providerId} on ${id}${parsed.data.disabledReason ? ` (reason: ${parsed.data.disabledReason})` : ""}`
      : isEnabling
      ? `Feed binding enabled: ${providerId} on ${id}`
      : `Feed binding governance updated: ${providerId} on ${id}`,
    targetType: "TENANT_FEED_BINDING",
    targetId: existing.id,
    tenantId: id,
    severity: isDisabling ? "WARN" : "INFO",
    payload: { isActive: parsed.data.isActive, disabledReason: parsed.data.disabledReason ?? null },
  });

  return json(next);
}
