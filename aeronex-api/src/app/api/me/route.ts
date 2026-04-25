import { authorize, json, json400, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  // Try DB lookup first; fall back to auth-context for demo/synthetic users
  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    include: { tenant: true },
  });

  if (!user) {
    // Demo-mode synthetic user: return context-derived profile
    return json({
      id: ctx.userId, email: ctx.email, name: ctx.email.split("@")[0],
      realm: ctx.realm, role: ctx.role,
      mustChangePassword: false,
      tenantId: ctx.tenantId, tenant: null,
    });
  }

  return json({
    id: user.id, email: user.email, name: user.name,
    realm: user.realm, role: user.role,
    mustChangePassword: user.mustChangePassword,
    tenantId: user.tenantId, tenant: user.tenant
      ? { id: user.tenant.id, name: user.tenant.name, environment: user.tenant.environment, lifecycle: user.tenant.lifecycle }
      : null,
  });
}

// ─────────────────────────────────────────────────────────────
// PATCH /api/me — self-service profile update for the signed-in user.
// Only safe, low-risk fields are mutable here. Email, role, realm,
// tenantId, password, 2FA secret are explicitly NOT mutable on this
// endpoint — those have dedicated, audited paths.
// ─────────────────────────────────────────────────────────────
const PatchMe = z.object({
  name: z.string().trim().min(1).max(120).optional(),
});

export async function PATCH(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchMe.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const data = parsed.data;
  if (Object.keys(data).length === 0) return json400("No mutable fields provided");

  const existing = await prisma.user.findUnique({ where: { id: ctx.userId } });
  if (!existing) {
    // Demo / synthetic user — nothing to persist; return acknowledged-no-op.
    return json({ ok: true, persisted: false, note: "Synthetic user — profile not persisted." });
  }

  const updated = await prisma.user.update({ where: { id: ctx.userId }, data });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: existing.email,
    role: ctx.role,
    action: `Profile updated: ${Object.keys(data).join(", ")}`,
    targetType: "USER",
    targetId: ctx.userId,
    tenantId: ctx.tenantId,
    severity: "INFO",
    payload: { changedFields: Object.keys(data) },
  });

  return json({ ok: true, persisted: true, user: { id: updated.id, name: updated.name, email: updated.email } });
}
