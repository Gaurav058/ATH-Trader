import { authorize, json, json400, INFRAOS_READ, INFRAOS_WRITE, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/password-hash";
import { sendOnboardingNotification } from "@/lib/emails/tenant-onboarding-notification";
import { createBrokerWelcomeDraft } from "@/lib/email-drafts";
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
          { brokerPortalHost: { contains: q, mode: "insensitive" as const } },
          { clientPortalHost: { contains: q, mode: "insensitive" as const } },
        ] }
      : {}),
  };
  const tenants = await prisma.tenant.findMany({ where, orderBy: { lastActivity: "desc" } });
  return json(tenants);
}

// ── Tenant creation ──────────────────────────────────────────────────────
// Provisions a tenant + initial BROKER_ADMIN user atomically. Now also:
//   1. Captures the broker's chosen broker-portal + client-portal domains
//      and path slugs (R3). Hosts are unique across tenants.
//   2. Optionally records a TenantPayment row if the operator captured the
//      manual payment in the same form (R4).
//   3. Creates an EmailDraft for the broker-admin welcome email — the
//      operator copies it from the Drafts page and sends manually (R5).
const HostnameSchema = z
  .string()
  .min(3)
  .max(253)
  // Loose hostname regex — supports subdomains, hyphens, but no scheme/path.
  .regex(/^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$/, "Invalid hostname");

const PathSlugSchema = z
  .string()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/, "Slug must be lowercase, digits/hyphens, 2–64 chars");

const CreateTenant = z.object({
  name: z.string().min(2),
  legalEntity: z.string().min(2),
  region: z.string(),
  primaryDomain: z.string().optional(),
  contactPhone:   z.string().min(5).max(40).optional(),
  contactAddress: z.string().min(5).max(500).optional(),
  plan: z.enum(["STANDARD","PRO","ENTERPRISE","CUSTOM"]).default("STANDARD"),
  billingCycle: z.enum(["MONTHLY","QUARTERLY","ANNUAL"]).default("MONTHLY"),
  environment: z.enum(["PROD","STAGE","DEV"]).default("STAGE"),
  lifecycle: z.enum([
    "DRAFT","ONBOARDING","PROVISIONING","CONFIG_PENDING","QA_REVIEW","READY","LIVE",
  ]).default("ONBOARDING"),
  // Initial admin
  adminEmail: z.string().email().max(200),
  adminName:  z.string().min(2).max(200),

  // ── R3: per-broker custom-domain config ────────────────────────────────
  brokerPortalHost:   HostnameSchema.optional(),
  brokerPortalPath:   PathSlugSchema.optional(),
  clientPortalHost:   HostnameSchema.optional(),
  clientPortalPath:   PathSlugSchema.optional(),
  brokerSupportEmail: z.string().email().max(200).optional(),
  domainOwnership:    z.enum(["BROKER_OWNED","AERONEX_REGISTERED"]).default("BROKER_OWNED"),

  // ── R4: optional payment capture in the same form ──────────────────────
  payment: z.object({
    amount:      z.coerce.number().positive(),
    currency:    z.string().min(3).max(3).default("USD"),
    method:      z.enum(["BANK_TRANSFER","WIRE","CARD","CRYPTO","CASH","OTHER"]).default("BANK_TRANSFER"),
    reference:   z.string().max(120).optional(),
    periodStart: z.coerce.date(),
    periodEnd:   z.coerce.date(),
    notes:       z.string().max(1000).optional(),
  }).optional(),
});

function generateTempPassword(): string {
  return crypto.randomBytes(18).toString("base64url");
}

async function nextBrokerId(): Promise<string> {
  const rows = await prisma.tenant.findMany({
    where: { id: { startsWith: "BRK-" } },
    select: { id: true },
  });
  let maxNum = 1000;
  for (const r of rows) {
    const m = /^BRK-(\d+)$/.exec(r.id);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `BRK-${String(maxNum + 1).padStart(4, "0")}`;
}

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

  // Pre-flight: email no longer globally unique post-R2. We check whether
  // a BROKER user with the same email already exists in ANY tenant — that's
  // not strictly a violation under the new schema, but creating a duplicate
  // BROKER_ADMIN for the same operator across tenants is almost certainly
  // a mistake the operator wants to catch early. CLIENT users with the same
  // email are fine and not pre-checked here.
  const dupBrokerAdmin = await prisma.user.findFirst({
    where: { email: data.adminEmail, realm: "BROKER" },
    select: { id: true, tenantId: true },
  });
  if (dupBrokerAdmin) {
    return json400(`A broker user with email ${data.adminEmail} already exists (tenant ${dupBrokerAdmin.tenantId})`);
  }

  // Pre-flight: hostnames must be globally unique across tenants.
  if (data.brokerPortalHost) {
    const dupHost = await prisma.tenant.findFirst({
      where: { OR: [{ brokerPortalHost: data.brokerPortalHost }, { clientPortalHost: data.brokerPortalHost }] },
      select: { id: true },
    });
    if (dupHost) return json400(`Hostname ${data.brokerPortalHost} is already bound to ${dupHost.id}`);
  }
  if (data.clientPortalHost) {
    const dupHost = await prisma.tenant.findFirst({
      where: { OR: [{ brokerPortalHost: data.clientPortalHost }, { clientPortalHost: data.clientPortalHost }] },
      select: { id: true },
    });
    if (dupHost) return json400(`Hostname ${data.clientPortalHost} is already bound to ${dupHost.id}`);
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  let created: {
    tenant: Awaited<ReturnType<typeof prisma.tenant.create>>;
    admin: { id: string; email: string; name: string; role: string };
    paymentId: string | null;
  } | null = null;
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
            // R3
            brokerPortalHost:   data.brokerPortalHost,
            brokerPortalPath:   data.brokerPortalPath,
            clientPortalHost:   data.clientPortalHost,
            clientPortalPath:   data.clientPortalPath,
            brokerSupportEmail: data.brokerSupportEmail,
            domainOwnership:    data.domainOwnership,
            // domainStatus stays at the default PENDING_DNS
            // nextRenewal is set from payment.periodEnd below, if provided
            nextRenewal: data.payment?.periodEnd ?? null,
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

        // R3: persist domain bindings if hosts were captured.
        if (data.brokerPortalHost) {
          await tx.domainBinding.create({
            data: {
              tenantId: tenant.id,
              kind: "BROKER_PORTAL",
              host: data.brokerPortalHost,
            },
          });
        }
        if (data.clientPortalHost) {
          await tx.domainBinding.create({
            data: {
              tenantId: tenant.id,
              kind: "CLIENT_PORTAL",
              host: data.clientPortalHost,
            },
          });
        }

        // R4: payment capture (optional in the same form).
        let paymentId: string | null = null;
        if (data.payment) {
          const p = data.payment;
          const pay = await tx.tenantPayment.create({
            data: {
              tenantId: tenant.id,
              amount: p.amount,
              currency: p.currency,
              method: p.method,
              reference: p.reference,
              uploadedById: ctx.userId,
              periodStart: p.periodStart,
              periodEnd: p.periodEnd,
              notes: p.notes,
            },
            select: { id: true },
          });
          paymentId = pay.id;
        }

        return { tenant, admin, paymentId };
      });
      break;
    } catch (err) {
      lastErr = err;
      if (isUniqueViolationOn(err, "id")) continue;
      if (isUniqueViolationOn(err, "email")) {
        return json400(`A user with email ${data.adminEmail} already exists`);
      }
      if (isUniqueViolationOn(err, "brokerPortalHost") || isUniqueViolationOn(err, "clientPortalHost") || isUniqueViolationOn(err, "host")) {
        return json400(`Hostname already bound to another tenant`);
      }
      throw err;
    }
  }
  if (!created) {
    return json400(`Could not allocate a Broker ID after 5 attempts: ${(lastErr as Error)?.message ?? "unknown"}`);
  }

  // Audit
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Tenant created: ${created.tenant.id}`, targetType: "TENANT", targetId: created.tenant.id,
    tenantId: created.tenant.id, severity: "INFO",
    payload: {
      name: created.tenant.name,
      environment: created.tenant.environment,
      plan: created.tenant.plan,
      brokerPortalHost: created.tenant.brokerPortalHost,
      clientPortalHost: created.tenant.clientPortalHost,
      paymentId: created.paymentId,
    },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Initial BROKER_ADMIN provisioned: ${created.admin.email}`,
    targetType: "USER", targetId: created.admin.id,
    tenantId: created.tenant.id, severity: "WARN",
    payload: { email: created.admin.email, role: created.admin.role, mustChangePassword: true },
  });

  // Best-effort super-admin onboarding notification (unchanged from before).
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
    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: `Onboarding notification THREW: ${(err as Error).message?.slice(0, 200) || "unknown"}`,
      targetType: "TENANT", targetId: created.tenant.id,
      tenantId: created.tenant.id,
      severity: "WARN",
      payload: { error: (err as Error).message },
    }).catch(() => {});
  }

  // ── R5: broker-admin welcome as an EmailDraft (no auto-send) ────────────
  let welcomeDraft: { draftId: string; toEmail: string; portalUrl: string } | { error: string } | null = null;
  try {
    const draft = await createBrokerWelcomeDraft({
      tenant: {
        id: created.tenant.id,
        name: created.tenant.name,
        legalEntity: created.tenant.legalEntity,
        environment: created.tenant.environment,
        brokerPortalHost: created.tenant.brokerPortalHost,
        brokerPortalPath: created.tenant.brokerPortalPath,
        domainStatus: created.tenant.domainStatus,
      },
      admin: { email: created.admin.email, name: created.admin.name, tempPassword },
      createdBy: ctx.userId,
    });
    welcomeDraft = {
      draftId: draft.id,
      toEmail: draft.toEmail,
      portalUrl: (draft.context as { portalUrl?: string } | null)?.portalUrl ?? "",
    };
    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: `Broker-admin welcome DRAFT created (id=${draft.id})`,
      targetType: "USER", targetId: created.admin.id,
      tenantId: created.tenant.id,
      severity: "INFO",
      // Audit deliberately omits the temp password.
      payload: { draftId: draft.id, to: draft.toEmail },
    }).catch(() => {});
  } catch (err) {
    welcomeDraft = { error: (err as Error).message?.slice(0, 200) || "unknown" };
    await audit({
      actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
      action: `Broker-admin welcome DRAFT failed: ${(err as Error).message?.slice(0, 200) || "unknown"}`,
      targetType: "USER", targetId: created.admin.id,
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
        // ⚠ One-time display only. Never persisted. Caller must surface to the
        // operator immediately; the EmailDraft body also contains it.
        tempPassword,
        mustChangePassword: true,
      },
      paymentId: created.paymentId,
      welcomeDraft,
    },
    { status: 201 },
  );
}
