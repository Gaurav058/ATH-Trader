import { authorize, json, json400, json403, json404, BROKER_READ, BROKER_ADMIN, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";
import bcrypt from "bcryptjs";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, realm: true, role: true,
      tenantId: true, twoFactorEnabled: true, lastLoginAt: true,
      clientAccountId: true, createdAt: true, updatedAt: true,
    },
  });
  if (!user) return json404("User not found");
  if (ctx.realm === "BROKER" && user.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  return json(user);
}

// ── PATCH /api/users/:id — update user role, name, or reset password ────
const PatchUser = z.object({
  name:               z.string().min(1).max(200).optional(),
  role:               z.string().optional(),
  mustChangePassword: z.boolean().optional(),
  newPassword:        z.string().min(8).max(128).optional(),
  twoFactorEnabled:   z.boolean().optional(),
});

export async function PATCH(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = PatchUser.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return json404("User not found");
  if (ctx.realm === "BROKER" && user.tenantId !== ctx.tenantId) return json403("Out of tenant scope");

  // ── Role validation ─────────────────────────────────────────
  const BROKER_ROLES = ["BROKER_ADMIN", "BROKER_MANAGER", "BROKER_SUPPORT", "BROKER_RISK"];
  const INFRAOS_ROLES = ["PROVIDER_ADMIN", "SUPPORT", "SECURITY", "BILLING", "READ_ONLY"];

  if (parsed.data.role) {
    if (user.realm === "BROKER" && !BROKER_ROLES.includes(parsed.data.role)) {
      return json400(`Invalid role for BROKER user. Valid: ${BROKER_ROLES.join(", ")}`);
    }
    if (user.realm === "INFRAOS" && !INFRAOS_ROLES.includes(parsed.data.role)) {
      return json400(`Invalid role for INFRAOS user. Valid: ${INFRAOS_ROLES.join(", ")}`);
    }
    // Broker admins cannot change InfraOS user roles
    if (ctx.realm === "BROKER" && user.realm === "INFRAOS") {
      return json403("Broker admins cannot modify InfraOS users");
    }
    // Cannot change CLIENT user roles via this endpoint
    if (user.realm === "CLIENT") {
      return json400("Client user roles cannot be changed via admin API");
    }
  }

  // ── Build update payload ────────────────────────────────────
  const data: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) data.name = parsed.data.name;
  if (parsed.data.role !== undefined) data.role = parsed.data.role;
  if (parsed.data.mustChangePassword !== undefined) data.mustChangePassword = parsed.data.mustChangePassword;
  if (parsed.data.twoFactorEnabled === false) {
    data.twoFactorEnabled = false;
    data.twoFactorSecret = null;
    data.twoFactorPending = null;
    data.twoFactorEnrolledAt = null;
  }
  if (parsed.data.newPassword) {
    data.passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    data.mustChangePassword = true; // force password change on next login
  }

  if (Object.keys(data).length === 0) return json400("No fields to update");

  const updated = await prisma.user.update({
    where: { id },
    data,
    select: {
      id: true, email: true, name: true, realm: true, role: true,
      tenantId: true, twoFactorEnabled: true, mustChangePassword: true,
    },
  });

  const changes = Object.keys(data).filter(k => k !== "passwordHash");
  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `User updated: ${user.email} — ${changes.join(", ")}${parsed.data.newPassword ? " + password reset" : ""}`,
    targetType: "USER",
    targetId: id,
    tenantId: user.tenantId ?? undefined,
    severity: parsed.data.role ? "WARN" : "INFO",
    payload: { prev: { role: user.role, name: user.name }, next: { role: updated.role, name: updated.name } },
  });

  return json(updated);
}
