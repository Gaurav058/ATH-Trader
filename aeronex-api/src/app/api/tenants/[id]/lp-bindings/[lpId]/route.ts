import { authorize, json, json400, json404, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

const Patch = z.object({ routePolicy: z.string().min(1) });

export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string; lpId: string }> }) {
  const { id, lpId } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const parsed = Patch.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const existing = await prisma.tenantLPBinding.findUnique({ where: { tenantId_lpId: { tenantId: id, lpId } } });
  if (!existing) return json404("Binding not found");

  const next = await prisma.tenantLPBinding.update({
    where: { id: existing.id }, data: { routePolicy: parsed.data.routePolicy },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `LP route policy updated: ${lpId} → ${parsed.data.routePolicy}`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "INFO",
  });
  return json(next);
}

export async function DELETE(req: Request, ctxParams: { params: Promise<{ id: string; lpId: string }> }) {
  const { id, lpId } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const existing = await prisma.tenantLPBinding.findUnique({ where: { tenantId_lpId: { tenantId: id, lpId } } });
  if (!existing) return json404("Binding not found");
  await prisma.tenantLPBinding.delete({ where: { id: existing.id } });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `LP binding removed: ${lpId} from ${id}`,
    targetType: "TENANT", targetId: id, tenantId: id, severity: "WARN",
  });
  return json({ ok: true });
}
