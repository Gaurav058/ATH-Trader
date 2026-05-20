import {
  authorize, json, json400, json409,
  BROKER_READ, BROKER_ADMIN, INFRAOS_READ, INFRAOS_WRITE,
  isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password-hash";
import { z } from "zod";
import crypto from "node:crypto";

// ── GET /api/clients — list clients in caller's tenant ───────────────────
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const clients = await prisma.client.findMany({
    where: { tenantId: ctx.tenantId! },
    orderBy: { createdAt: "desc" },
  });
  return json(clients);
}

// ── POST /api/clients — broker-driven client onboarding ──────────────────
// The broker admin onboards a new end-client. We create both the Client row
// (the trading-account-owner record) AND the User row (the login identity)
// in one atomic transaction, hash the temp password with argon2id, set
// mustChangePassword=true, and return the temp password ONCE for one-time
// display. The password is never logged.
//
// RBAC:
//   - BROKER + BROKER_ADMIN → tenantId taken from session
//   - INFRAOS + PROVIDER_ADMIN → tenantId taken from X-Tenant-Id header
//     (lets provider staff onboard on behalf of a broker during support)
const CreateClient = z.object({
  firstName:   z.string().min(1).max(100),
  lastName:    z.string().min(1).max(100),
  email:       z.string().email().max(200),
  country:     z.string().min(2).max(60).optional(),
  kyc:         z.enum(["NONE", "PENDING", "BASIC", "FULL"]).default("NONE"),
  kycTier:     z.enum(["NONE", "PENDING", "BASIC", "FULL"]).optional(),
  maxAccounts: z.number().int().min(1).max(20).default(3),
});

/** 24-char URL-safe random password (~144 bits entropy). */
function generateTempPassword(): string {
  return crypto.randomBytes(18).toString("base64url");
}

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_WRITE, ...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = CreateClient.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const tenantId = ctx.tenantId!;
  const { firstName, lastName, email, country, kyc, kycTier, maxAccounts } = parsed.data;
  const fullName = `${firstName} ${lastName}`.trim();

  // ── Pre-flight uniqueness checks ────────────────────────────────
  // R2 — uniqueness is per (realm, tenantId, email). We only reject if a
  // CLIENT login already exists in THIS tenant for that address; the same
  // address may legitimately exist at other brokers.
  const [tenant, existingUser, existingClient] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } }),
    prisma.user.findUnique({
      where: { realm_tenantId_email: { realm: "CLIENT", tenantId, email } },
      select: { id: true },
    }),
    prisma.client.findFirst({ where: { tenantId, email }, select: { id: true } }),
  ]);
  if (!tenant)         return json400("Tenant not found");
  if (existingUser)    return json409("A login already exists for this email");
  if (existingClient)  return json409("A client with this email already exists in this tenant");

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  // Atomic: Client + User must exist together, or not at all.
  const created = await prisma.$transaction(async (tx) => {
    // Next CL-XXXX code, scoped to tenant. We re-read inside the tx for a
    // tighter window between read and insert; the @@unique([tenantId,code])
    // constraint is the authoritative guard against duplicates.
    const lastClient = await tx.client.findFirst({
      where: { tenantId },
      orderBy: { code: "desc" },
      select: { code: true },
    });
    const nextNum = lastClient ? parseInt(lastClient.code.replace("CL-", ""), 10) + 1 : 1;
    const clientCode = `CL-${String(nextNum).padStart(4, "0")}`;

    const client = await tx.client.create({
      data: {
        tenantId,
        code: clientCode,
        name: fullName,
        email,
        country,
        kyc,
        kycTier: (kycTier ?? kyc) as "NONE" | "PENDING" | "BASIC" | "FULL",
        maxAccounts,
        status: "ACTIVE",
      },
    });

    const user = await tx.user.create({
      data: {
        email,
        name: fullName,
        passwordHash,
        realm: "CLIENT",
        role: "TRADER",
        tenantId,
        mustChangePassword: true,
      },
      select: { id: true, email: true, name: true },
    });

    return { client, user };
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: `Client onboarded: ${created.client.code} (${email})`,
    targetType: "CLIENT",
    targetId: created.client.id,
    tenantId,
    severity: "WARN",
    payload: {
      clientCode: created.client.code,
      email,
      kyc,
      userId: created.user.id,
      mustChangePassword: true,
    },
  });

  return json(
    {
      client: created.client,
      login: {
        userId: created.user.id,
        email: created.user.email,
        name: created.user.name,
        // ⚠ One-time display only. Never persisted in any log. Caller must
        // surface this to the broker immediately; it cannot be retrieved.
        tempPassword,
        mustChangePassword: true,
      },
    },
    { status: 201 },
  );
}
