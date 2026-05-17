import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password-hash";
import { sendOnboardingNotification } from "@/lib/emails/tenant-onboarding-notification";
import { z } from "zod";
import crypto from "node:crypto";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;
  const url = new URL(req.url);
  const lifecycle = url.searchParams.get("lifecycle") ?? undefined;
  const q = url.searchParams.get("q") ?? "";
  const envHeader = req.headers.get("x-environment");
  const envFilter = envHeader && ["PROD", "STAGE", "DEV"].includes(envHeader) ? envHeader : undefined;
  const where = {
    ...(lifecycle ? { lifecycle: lifecycle as never } : {}),
    ...(envFilter ? { environment: envFilter as never } : {}),
    ...(q
      ? { OR: [
          { id: { contains: q, mode: "insensitive" as const } },
          { name: { contains: q, mode: "insensitive" as const } },
          { primaryDomain: { contains: q, mode: "insensitive" as const } },
        ] }
      : {}),
  };
  const tenants = await prisma.tenant.findMany({ where, orderBy: { lastActivity: "desc" } });
  return json(tenants);
}

// ── Tenant creation ──────────────────────────────────────────────────────
// The InfraOS operator creates a tenant AND its initial BROKER_ADMIN user
// in one atomic transaction. The temp password is returned to the caller
// ONCE in the response body for one-time display. It is never logged.
const CreateTenant = z.object({
  id: z.string().regex(/^BRK-\d{4,}$/),
  name: z.string().min(2),
  legalEntity: z.string().min(2),
  region: z.string(),
  primaryDomain: z.string().optional(),
  // New: operational contact captured during onboarding. Both optional at
  // the API layer for tooling / scripted creation; the UI form treats them
  // as required so human-driven onboarding always collects them.
  contactPhone:   z.string().min(5).max(40).optional(),
  contactAddress: z.string().min(5).max(500).optional(),
  plan: z.enum(["STANDARD","PRO","ENTERPRISE","CUSTOM"]).default("STANDARD"),
  billingCycle: z.enum(["MONTHLY","QUARTERLY","ANNUAL"]).default("MONTHLY"),
  environment: z.enum(["PROD","STAGE","DEV"]).default("STAGE"),
  // Initial admin — required so the new broker tenant is loggable from the start.
  adminEmail: z.string().email().max(200),
  adminName:  z.string().min(2).max(200),
});

/** 24-char URL-safe random password (~144 bits entropy). */
function generateTempPassword(): string {
  return crypto.randomBytes(18).toString("base64url");
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const body = await req.json().catch(() => ({}));
  const parsed = CreateTenant.safeParse(body);
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const data = parsed.data;

  // Pre-flight: tenant id + admin email uniqueness — fail fast before doing
  // crypto work or opening a transaction.
  const [existingTenant, existingUser] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: data.id }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: data.adminEmail }, select: { id: true } }),
  ]);
  if (existingTenant) return json400(`Tenant ${data.id} already exists`);
  if (existingUser)   return json400(`A user with email ${data.adminEmail} already exists`);

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  // Atomic: tenant + initial admin must exist together, or not at all.
  const created = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        id: data.id,
        name: data.name,
        legalEntity: data.legalEntity,
        region: data.region,
        primaryDomain: data.primaryDomain,
        contactPhone:   data.contactPhone,
        contactAddress: data.contactAddress,
        plan: data.plan,
        billingCycle: data.billingCycle,
        environment: data.environment,
        lifecycle: "ONBOARDING",
        launch: "PLANNED",
      },
    });
    const admin = await tx.user.create({
      data: {
        email: data.adminEmail,
        name: data.adminName,
        passwordHash,
        realm: "BROKER",
        role: "BROKER_ADMIN",
        tenantId: tenant.id,
        mustChangePassword: true,
      },
      select: { id: true, email: true, name: true, role: true },
    });
    return { tenant, admin };
  });

  // Audit — best-effort outside transaction so an audit hiccup never
  // rolls back a successful tenant creation. Two entries: tenant + admin.
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Tenant created: ${created.tenant.id}`, targetType: "TENANT", targetId: created.tenant.id,
    tenantId: created.tenant.id, severity: "INFO",
    payload: { name: created.tenant.name, environment: created.tenant.environment, plan: created.tenant.plan },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Initial BROKER_ADMIN provisioned: ${created.admin.email}`,
    targetType: "USER", targetId: created.admin.id,
    tenantId: created.tenant.id, severity: "WARN",
    payload: { email: created.admin.email, role: created.admin.role, mustChangePassword: true },
  });

  // Best-effort super-admin notification. Never blocks the response — a mail
  // outage must not roll back a tenant that's already committed to the DB.
  // Both branches are audited so the super-admin can see (in the audit log)
  // when a notification was suppressed and why.
  try {
    const result = await sendOnboardingNotification({
      tenant: {
        id: created.tenant.id,
        name: created.tenant.name,
        legalEntity: created.tenant.legalEntity,
        region: created.tenant.region,
        primaryDomain: created.tenant.primaryDomain,
        contactPhone: created.tenant.contactPhone,
        contactAddress: created.tenant.contactAddress,
        plan: created.tenant.plan,
        environment: created.tenant.environment,
        billingCycle: created.tenant.billingCycle,
        lifecycle: created.tenant.lifecycle,
        // Tenant model has no createdAt; we just created it synchronously
        // above, so the wall clock is the createdAt for notification purposes.
        createdAt: new Date(),
      },
      initialAdmin: { email: created.admin.email, name: created.admin.name },
      createdBy: { userId: ctx.userId, label: "InfraOS Operator" },
    });
    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: result.sent
        ? `Onboarding notification sent to ${result.to}`
        : `Onboarding notification SUPPRESSED: ${result.reason}`,
      targetType: "TENANT", targetId: created.tenant.id,
      tenantId: created.tenant.id,
      severity: result.sent ? "INFO" : "WARN",
      payload: result,
    }).catch(() => {});
  } catch (err) {
    // sendOnboardingNotification already swallows internally and returns a
    // result, but guard against any unexpected throw so a mail bug never
    // taints a successful create.
    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: `Onboarding notification THREW: ${(err as Error).message?.slice(0, 200) || "unknown"}`,
      targetType: "TENANT", targetId: created.tenant.id,
      tenantId: created.tenant.id,
      severity: "WARN",
      payload: { error: (err as Error).message },
    }).catch(() => {});
  }

  return json(
    {
      ...created.tenant,
      initialAdmin: {
        id: created.admin.id,
        email: created.admin.email,
        name: created.admin.name,
        // ⚠ One-time display only. Never persisted in any log. Caller must
        // surface this to the operator immediately; it cannot be retrieved.
        tempPassword,
        mustChangePassword: true,
      },
    },
    { status: 201 },
  );
}
