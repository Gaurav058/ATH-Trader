import { authorize, json, json404, json400, isCtx, BROKER_ADMIN, BROKER_READ } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_READ, requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const g = await prisma.accountGroup.findFirst({
    where: { id, tenantId: ctx.tenantId! },
    include: { accounts: { select: { id: true, status: true, balance: true, currency: true, clientId: true } } },
  });
  if (!g) return json404("Account group not found");
  return json(g);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_ADMIN, requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const body = await req.json().catch(() => ({}));
  const existing = await prisma.accountGroup.findFirst({ where: { id, tenantId: ctx.tenantId! } });
  if (!existing) return json404("Account group not found");
  const data: Record<string, unknown> = {};
  if (typeof body.name === "string") {
    const dup = await prisma.accountGroup.findFirst({ where: { tenantId: ctx.tenantId!, name: body.name, id: { not: id } } });
    if (dup) return json400(`Account group "${body.name}" already exists`);
    data.name = body.name;
  }
  if (typeof body.description === "string") data.description = body.description;
  if (typeof body.policy === "string") data.policy = body.policy;
  if (typeof body.maxLeverage === "string") data.maxLeverage = body.maxLeverage;
  if (typeof body.restriction === "string") data.restriction = body.restriction;
  // G2 (Phase 2D) — accept an updated symbol whitelist. Normalised: trimmed,
  // uppercased, deduped, blanks dropped. Empty array means "all allowed".
  if (Array.isArray(body.allowedSymbols)) {
    data.allowedSymbols = Array.from(new Set(
      (body.allowedSymbols as unknown[])
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length > 0),
    ));
  }
  const g = await prisma.accountGroup.update({ where: { id }, data });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "ACCOUNT_GROUP_UPDATE", targetType: "AccountGroup", targetId: id,
    tenantId: ctx.tenantId!, severity: "INFO", payload: { before: existing, after: g },
  });
  return json(g);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_ADMIN, requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const existing = await prisma.accountGroup.findFirst({ where: { id, tenantId: ctx.tenantId! } });
  if (!existing) return json404("Account group not found");
  const accounts = await prisma.account.count({ where: { groupId: id } });
  if (accounts > 0) return json400(`Cannot delete: ${accounts} accounts still bound`);
  await prisma.accountGroup.delete({ where: { id } });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "ACCOUNT_GROUP_DELETE", targetType: "AccountGroup", targetId: id,
    tenantId: ctx.tenantId!, severity: "WARN", payload: { name: existing.name },
  });
  return json({ ok: true });
}
