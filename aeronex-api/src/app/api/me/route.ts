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

// ── PATCH /api/me — update own profile fields ──────────────────────
const PatchMe = z.object({
  agreementSigned: z.boolean().optional(),
  preferences: z.record(z.unknown()).optional(),
  notificationPreferences: z.record(z.unknown()).optional(),
});

export async function PATCH(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchMe.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const data: Record<string, unknown> = {};
  if (parsed.data.agreementSigned !== undefined) data.agreementSigned = parsed.data.agreementSigned;
  if (parsed.data.preferences !== undefined) data.preferences = parsed.data.preferences;
  if (parsed.data.notificationPreferences !== undefined) data.notificationPreferences = parsed.data.notificationPreferences;

  if (Object.keys(data).length === 0) return json400("No fields to update");

  const updated = await prisma.user.update({
    where: { id: ctx.userId },
    data,
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `Profile updated: ${Object.keys(data).join(", ")}`,
    targetType: "USER",
    targetId: ctx.userId,
    tenantId: ctx.tenantId,
    severity: "INFO",
  });

  return json({
    id: updated.id, email: updated.email, name: updated.name,
    realm: updated.realm, role: updated.role,
  });
}
