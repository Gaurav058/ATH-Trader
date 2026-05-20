import { authorize, json, json400, json403, json404, json409, BROKER_READ, BROKER_ADMIN, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password-hash";
import { z } from "zod";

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

// ── PATCH /api/users/:id — update user role, name, email, or reset password ──
// Email change is a privileged operation: it changes the login identifier
// itself. Allowed for: BROKER_ADMIN within their own tenant, INFRAOS write
// roles globally. Email uniqueness is enforced before commit, and the change
// is audited with WARN severity so it surfaces in the audit log.
const PatchUser = z.object({
  email:              z.string().email().max(200).optional(),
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

  // ── Email-change pre-flight ─────────────────────────────────
  // We normalize to lowercase to match how NextAuth resolves logins, and
  // refuse if any other User row already owns that address. This is the
  // SAME guard that POST /api/users uses; keep them in sync.
  let nextEmail: string | undefined;
  if (parsed.data.email !== undefined) {
    nextEmail = parsed.data.email.trim().toLowerCase();
    if (nextEmail !== user.email.toLowerCase()) {
      // Broker admins cannot rename InfraOS users (privilege escalation guard).
      if (ctx.realm === "BROKER" && user.realm === "INFRAOS") {
        return json403("Broker admins cannot modify InfraOS users");
      }
      // R2 — uniqueness is per (realm, tenantId, email). A collision can
      // only exist within the same scope as the user we're updating. We use
      // findFirst because tenantId is nullable for INFRAOS rows (and the
      // compound key can't be queried with a null component).
      const collision = await prisma.user.findFirst({
        where: { realm: user.realm, tenantId: user.tenantId, email: nextEmail },
        select: { id: true },
      });
      if (collision && collision.id !== user.id) {
        return json409("Another user already owns that email");
      }
    } else {
      nextEmail = undefined; // no-op
    }
  }

  // ── Build update payload ────────────────────────────────────
  const data: Record<string, unknown> = {};
  if (nextEmail !== undefined) data.email = nextEmail;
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
    // argon2id (matches POST /api/users and the rest of the codebase).
    // Legacy bcrypt hashes still verify via verifyAndMaybeRehash on login.
    data.passwordHash = await hashPassword(parsed.data.newPassword);
    // Default to forcing a change-on-next-login (this is the safe behavior
    // for help-desk style password RESETS where an operator chose the value).
    // BUT respect an explicit `mustChangePassword: false` when the admin is
    // setting a known password for themselves (e.g. provisioning their own
    // InfraOS account inline) — otherwise they'd be bounced to /change-password
    // on first login despite having just typed the password themselves.
    if (parsed.data.mustChangePassword === undefined) {
      data.mustChangePassword = true;
    }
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
  // Email or role changes are privileged → WARN. Pure name/MFA edits → INFO.
  const isPrivileged = !!(parsed.data.role || nextEmail);
  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `User updated: ${user.email} → ${updated.email} — ${changes.join(", ")}${parsed.data.newPassword ? " + password reset" : ""}`,
    targetType: "USER",
    targetId: id,
    tenantId: user.tenantId ?? undefined,
    severity: isPrivileged ? "WARN" : "INFO",
    payload: {
      prev: { email: user.email, role: user.role, name: user.name },
      next: { email: updated.email, role: updated.role, name: updated.name },
    },
  });

  return json(updated);
}
