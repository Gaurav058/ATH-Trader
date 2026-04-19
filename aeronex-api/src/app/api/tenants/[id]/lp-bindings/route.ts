import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

/**
 * GET /api/tenants/:id/lp-bindings — list LP bindings for this tenant.
 */
export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: [...INFRAOS_READ, ...INFRAOS_WRITE] });
  if (!isCtx(ctx)) return ctx;
  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) return json404("Tenant not found");
  const bindings = await prisma.tenantLPBinding.findMany({
    where: { tenantId: id },
    include: { lp: { select: { id: true, name: true, bridge: true, state: true } } },
    orderBy: { createdAt: "desc" },
  });
  return json(bindings);
}

const NewBinding = z.object({
  lpId: z.string(),
  routePolicy: z.string().optional(),
});

export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewBinding.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const tenant = await prisma.tenant.findUnique({ where: { id } });
  if (!tenant) return json404("Tenant not found");
  const lp = await prisma.liquidityProvider.findUnique({ where: { id: parsed.data.lpId } });
  if (!lp) return json404("LP not found");

  const binding = await prisma.tenantLPBinding.upsert({
    where: { tenantId_lpId: { tenantId: id, lpId: parsed.data.lpId } },
    update: { routePolicy: parsed.data.routePolicy ?? "A-Book Pass-through" },
    create: {
      tenantId: id, lpId: parsed.data.lpId,
      routePolicy: parsed.data.routePolicy ?? "A-Book Pass-through",
    },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `LP bound: ${lp.name} → ${tenant.name} (${binding.routePolicy})`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "INFO",
  });
  return json(binding, { status: 201 });
}
