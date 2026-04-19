import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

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
    include: { provider: { select: { id: true, name: true, mode: true, state: true } } },
    orderBy: { createdAt: "desc" },
  });
  return json(bindings);
}

const NewBinding = z.object({
  providerId: z.string(),
  override: z.string().optional(),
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

  const binding = await prisma.tenantFeedBinding.upsert({
    where: { tenantId_providerId: { tenantId: id, providerId: parsed.data.providerId } },
    update: { override: parsed.data.override ?? null },
    create: { tenantId: id, providerId: parsed.data.providerId, override: parsed.data.override ?? null },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Feed provider bound: ${provider.name} → ${tenant.name}`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "INFO",
  });
  return json(binding, { status: 201 });
}
