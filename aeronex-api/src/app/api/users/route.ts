import { authorize, json, json400, BROKER_READ, BROKER_ADMIN, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password-hash";
import { z } from "zod";
import crypto from "node:crypto";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const where = ctx.realm === "BROKER" && ctx.tenantId ? { tenantId: ctx.tenantId } : {};
  const users = await prisma.user.findMany({
    where,
    select: {
      id: true, email: true, name: true, realm: true, role: true,
      tenantId: true, twoFactorEnabled: true, lastLoginAt: true, createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return json(users);
}

// ── POST /api/users — create a new user (broker staff or infraos staff) ────
const BROKER_ROLES = ["BROKER_ADMIN", "BROKER_MANAGER", "BROKER_SUPPORT", "BROKER_RISK"] as const;
const INFRAOS_ROLES = ["PROVIDER_ADMIN", "SUPPORT", "SECURITY", "BILLING", "READ_ONLY"] as const;

// `password` is OPTIONAL. When omitted, the server generates a 24-char
// URL-safe random string (~144 bits entropy) and surfaces it in the response
// as `tempPassword` — one-time display, never persisted or logged. This
// mirrors the pattern in POST /api/clients and POST /api/tenants so the
// caller never has to invent passwords for newly-provisioned admins.
const CreateUser = z.object({
  email:    z.string().email().max(200),
  name:     z.string().min(1).max(200),
  password: z.string().min(8).max(128).optional(),
  realm:    z.enum(["BROKER", "INFRAOS"]),
  role:     z.string(),
  tenantId: z.string().optional(),
  mustChangePassword: z.boolean().default(true),
});

/** 24-char URL-safe random password (~144 bits entropy). */
function generateTempPassword(): string {
  return crypto.randomBytes(18).toString("base64url");
}

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = CreateUser.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { email, name, realm, role, mustChangePassword } = parsed.data;
  // If caller didn't supply one, mint it. `tempPassword` is reported back
  // to the caller only when server-generated; never echoed for the
  // caller-supplied case (since the caller already knows the value).
  const serverGenerated = !parsed.data.password;
  const password = parsed.data.password ?? generateTempPassword();

  // ── Realm/role validation ────────────────────────────────────
  if (realm === "BROKER") {
    if (!BROKER_ROLES.includes(role as typeof BROKER_ROLES[number])) {
      return json400(`Invalid role '${role}' for BROKER realm. Valid: ${BROKER_ROLES.join(", ")}`);
    }
  } else if (realm === "INFRAOS") {
    if (ctx.realm !== "INFRAOS") return json400("Only InfraOS admins can create InfraOS users");
    if (!INFRAOS_ROLES.includes(role as typeof INFRAOS_ROLES[number])) {
      return json400(`Invalid role '${role}' for INFRAOS realm. Valid: ${INFRAOS_ROLES.join(", ")}`);
    }
  }

  // ── Tenant scoping ──────────────────────────────────────────
  let tenantId: string | null = null;
  if (realm === "BROKER") {
    if (ctx.realm === "BROKER") {
      // Broker admin can only create users in their own tenant
      tenantId = ctx.tenantId;
    } else {
      // InfraOS can specify tenant
      tenantId = parsed.data.tenantId ?? null;
    }
    if (!tenantId) return json400("tenantId is required for BROKER realm users");

    // Verify tenant exists
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
    if (!tenant) return json400("Tenant not found");
  }

  // ── Uniqueness check ────────────────────────────────────────
  // R2 — uniqueness is per (realm, tenantId, email). For INFRAOS users
  // tenantId is null; findFirst handles both nullable and non-null tenants.
  const existing = await prisma.user.findFirst({
    where: { realm, tenantId, email },
    select: { id: true },
  });
  if (existing) return json400("A user with this email already exists");

  // ── Create user ─────────────────────────────────────────────
  // argon2id — same hasher used everywhere else in the codebase.
  // Legacy bcrypt hashes from older records are still verified at login
  // via verifyAndMaybeRehash and silently upgraded on next successful login.
  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      realm: realm as "BROKER" | "INFRAOS",
      role: role as any,
      tenantId,
      mustChangePassword,
    },
    select: {
      id: true, email: true, name: true, realm: true, role: true,
      tenantId: true, mustChangePassword: true, createdAt: true,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `User created: ${email} (${realm}/${role})`,
    targetType: "USER",
    targetId: user.id,
    tenantId: tenantId ?? undefined,
    severity: role === "BROKER_ADMIN" || role === "PROVIDER_ADMIN" ? "WARN" : "INFO",
    payload: { email, realm, role, tenantId },
  });

  // Surface the temp password ONCE, only if we generated it server-side.
  // The audit log never contains it (see payload above).
  const responseBody: typeof user & { tempPassword?: string; mustChangePassword?: boolean } = user;
  if (serverGenerated) {
    responseBody.tempPassword = password;
    responseBody.mustChangePassword = mustChangePassword;
  }
  return json(responseBody, { status: 201 });
}
