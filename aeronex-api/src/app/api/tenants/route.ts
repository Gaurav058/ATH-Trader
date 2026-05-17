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
//
// As of Phase 6, the Broker ID is ALWAYS server-generated — operators no
// longer pick BRK-####. Generation strategy: MAX(numeric part) + 1, starting
// baseline at BRK-1001 if no broker tenants exist yet. Race condition (two
// concurrent creates picking the same next id) is handled by a retry loop
// that catches Prisma's P2002 unique-violation on the tenant.id column and
// recomputes a fresh id. Up to 5 attempts before giving up — in practice
// even one collision is extremely rare given the low operator concurrency.
const CreateTenant = z.object({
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
  // Initial lifecycle. ONBOARDING is the sensible default for a freshly
  // created broker; the operator can override (e.g. straight to LIVE for a
  // pre-vetted migration) but most flows leave the default in place and
  // flip to LIVE later via the tenant Settings dialog.
  lifecycle: z.enum([
    "DRAFT","ONBOARDING","PROVISIONING","CONFIG_PENDING","QA_REVIEW","READY","LIVE",
  ]).default("ONBOARDING"),
  // Initial admin — required so the new broker tenant is loggable from the start.
  adminEmail: z.string().email().max(200),
  adminName:  z.string().min(2).max(200),
});

/** 24-char URL-safe random password (~144 bits entropy). */
function generateTempPassword(): string {
  return crypto.randomBytes(18).toString("base64url");
}

/**
 * Compute the next BRK-#### id. Baseline 1001 so the first real broker is
 * BRK-1001 — the 0001..0999 range is reserved for any future test/internal
 * tenants. We fetch all BRK-* ids and parse-max client-side because Postgres
 * lex ordering breaks at the 9999→10000 boundary (`'BRK-9999' > 'BRK-10000'`
 * lexicographically). Parsing the numeric tail is the correct comparison.
 */
async function nextBrokerId(): Promise<string> {
  const rows = await prisma.tenant.findMany({
    where: { id: { startsWith: "BRK-" } },
    select: { id: true },
  });
  let maxNum = 1000; // so the first generated id is BRK-1001
  for (const r of rows) {
    const m = /^BRK-(\d+)$/.exec(r.id);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `BRK-${String(maxNum + 1).padStart(4, "0")}`;
}

/** True when `err` is Prisma's P2002 unique-violation on a specific column. */
function isUniqueViolationOn(err: unknown, column: string): boolean {
  const e = err as { code?: string; meta?: { target?: string[] | string } };
  if (e.code !== "P2002") return false;
  const t = e.meta?.target;
  if (Array.isArray(t)) return t.includes(column);
  if (typeof t === "string") return t.includes(column);
  return false;
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const body = await req.json().catch(() => ({}));
  const parsed = CreateTenant.safeParse(body);
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const data = parsed.data;

  // Pre-flight: admin email uniqueness — fail fast before doing crypto work
  // or opening a transaction. (Tenant id is server-generated below, so it
  // can't pre-collide with operator intent.)
  const existingUser = await prisma.user.findUnique({
    where: { email: data.adminEmail },
    select: { id: true },
  });
  if (existingUser) return json400(`A user with email ${data.adminEmail} already exists`);

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  // Race-safe create: generate a candidate BRK-#### id, attempt the atomic
  // tenant+admin create, and on a P2002 collision on tenant.id (another
  // concurrent create allocated the same number) retry with a freshly
  // computed id. 5 attempts is far more than needed in practice.
  let created: { tenant: Awaited<ReturnType<typeof prisma.tenant.create>>; admin: { id: string; email: string; name: string; role: string } } | null = null;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidateId = await nextBrokerId();
    try {
      created = await prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.create({
          data: {
            id: candidateId,
            name: data.name,
            legalEntity: data.legalEntity,
            region: data.region,
            primaryDomain: data.primaryDomain,
            contactPhone:   data.contactPhone,
            contactAddress: data.contactAddress,
            plan: data.plan,
            billingCycle: data.billingCycle,
            environment: data.environment,
            lifecycle: data.lifecycle,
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
      break; // success
    } catch (err) {
      lastErr = err;
      // Two operators raced and allocated the same BRK-#### — recompute and retry.
      if (isUniqueViolationOn(err, "id")) continue;
      // Email race (vanishingly rare given the pre-check above): surface as 400.
      if (isUniqueViolationOn(err, "email")) {
        return json400(`A user with email ${data.adminEmail} already exists`);
      }
      // Anything else: bail.
      throw err;
    }
  }
  if (!created) {
    return json400(`Could not allocate a Broker ID after 5 attempts: ${(lastErr as Error)?.message ?? "unknown"}`);
  }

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
