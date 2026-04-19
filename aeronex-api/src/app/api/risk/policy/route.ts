import { authorize, json, json400, json404, INFRAOS_WRITE, INFRAOS_READ, BROKER_READ, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/** GET /api/risk/policy — returns the current tenant's risk configuration. */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const t = await prisma.tenant.findUnique({
    where: { id: ctx.tenantId! },
    select: {
      id: true, name: true,
      marginCallLevel: true, stopOutLevel: true,
      autoLiquidate: true, autoFreezeOnBreach: true,
      riskNotes: true,
    },
  });
  if (!t) return json404("Tenant not found");
  return json(t);
}

const PatchPolicy = z.object({
  marginCallLevel:    z.number().int().min(10).max(500).optional(),
  stopOutLevel:       z.number().int().min(5).max(400).optional(),
  autoLiquidate:      z.boolean().optional(),
  autoFreezeOnBreach: z.boolean().optional(),
  riskNotes:          z.string().max(2000).nullable().optional(),
  reason:             z.string().optional(),
});

/** PATCH /api/risk/policy — update risk thresholds and automation toggles. */
export async function PATCH(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchPolicy.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { reason, ...patch } = parsed.data;

  // Sanity: stop-out must be strictly below margin-call
  const prev = await prisma.tenant.findUnique({ where: { id: ctx.tenantId! } });
  if (!prev) return json404("Tenant not found");
  const nextCall = patch.marginCallLevel ?? prev.marginCallLevel;
  const nextStop = patch.stopOutLevel    ?? prev.stopOutLevel;
  if (nextStop >= nextCall) return json400("stopOutLevel must be below marginCallLevel");

  const t = await prisma.tenant.update({
    where: { id: ctx.tenantId! },
    data: patch,
    select: {
      id: true, marginCallLevel: true, stopOutLevel: true,
      autoLiquidate: true, autoFreezeOnBreach: true, riskNotes: true,
    },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Risk policy updated${reason ? ` · ${reason}` : ""} · call=${t.marginCallLevel}% stop=${t.stopOutLevel}% autoLiq=${t.autoLiquidate}`,
    targetType: "RISK_POLICY", targetId: ctx.tenantId!, tenantId: ctx.tenantId!,
    severity: patch.autoLiquidate === true ? "CRIT" : "WARN",
  });
  return json(t);
}
