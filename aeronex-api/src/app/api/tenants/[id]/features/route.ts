import { prisma } from "@/lib/prisma";
import { authorize, BROKER_READ, BROKER_ADMIN, CLIENT_TRADER, INFRAOS_READ, INFRAOS_WRITE, isCtx, json, json400, json403, json404 } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { z } from "zod";
import type { FeatureState } from "@prisma/client";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/tenants/[id]/features
 *   Returns all feature definitions merged with this tenant's TenantFeature overrides.
 *   INFRAOS can read any tenant; BROKER + CLIENT can only read their own.
 */
export async function GET(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...INFRAOS_WRITE, ...BROKER_READ, ...BROKER_ADMIN, ...CLIENT_TRADER],
  });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  if (ctx.realm !== "INFRAOS" && ctx.tenantId !== id) return json403("Forbidden");

  const [features, overrides] = await Promise.all([
    prisma.feature.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }),
    prisma.tenantFeature.findMany({ where: { tenantId: id } }),
  ]);
  const byId = new Map(overrides.map((o) => [o.featureId, o]));
  const rows = features.map((f) => ({
    ...f,
    override: byId.get(f.id) ?? null,
    effectiveState: byId.get(f.id)?.state ?? f.defaultState,
  }));
  return json(rows);
}

const Patch = z.object({
  featureId: z.string(),
  state: z.enum(["ENABLED", "DISABLED", "RESTRICTED", "HIDDEN"]),
  notes: z.string().optional(),
});

/**
 * PATCH /api/tenants/[id]/features
 *   INFRAOS writes the per-tenant override. BROKER cannot self-toggle.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS"],
    roles: INFRAOS_WRITE,
  });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const body = await req.json();
  const parsed = Patch.safeParse(body);
  if (!parsed.success) return json400(parsed.error.message);

  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) return json404("Tenant not found");
  const feature = await prisma.feature.findUnique({ where: { id: parsed.data.featureId } });
  if (!feature) return json404("Feature not found");

  // Validate userId exists before FK write (demo-mode uses synthetic IDs)
  let validUserId: string | null = ctx.userId;
  const userExists = await prisma.user.findUnique({ where: { id: validUserId }, select: { id: true } });
  if (!userExists) validUserId = null;

  const row = await prisma.tenantFeature.upsert({
    where: { tenantId_featureId: { tenantId: id, featureId: feature.id } },
    create: {
      tenantId: id,
      featureId: feature.id,
      state: parsed.data.state as FeatureState,
      notes: parsed.data.notes,
      updatedById: validUserId,
    },
    update: {
      state: parsed.data.state as FeatureState,
      notes: parsed.data.notes,
      updatedById: validUserId,
    },
  });
  await audit({
    tenantId: id,
    actorUserId: ctx.userId,
    actorLabel: ctx.userId,
    role: ctx.role,
    targetType: "TenantFeature",
    targetId: row.id,
    action: `FEATURE_${parsed.data.state}`,
    severity: feature.dangerous && parsed.data.state === "ENABLED" ? "CRIT" : "INFO",
    payload: { featureKey: feature.key, notes: parsed.data.notes ?? null },
  });
  return json(row);
}
