/**
 * GET /api/cron/renewal-drafts
 *
 * Daily cron entry-point (configured in aeronex-api/vercel.json).
 * For every tenant whose most recent TenantPayment.periodEnd falls
 * within the configured warning window (default: 14, 7, and 2 days
 * pre-expiry), authors an EmailDraft of kind RENEWAL_REMINDER — but
 * only if a draft hasn't already been authored for that same
 * (tenant, periodEnd) pair today.
 *
 * No email is sent. Drafts land in /operations/email-drafts for an
 * InfraOS operator to manually deliver. This intentionally matches
 * the R5 contract: AeroNex never sends transactional mail itself.
 *
 * Auth:
 *   Vercel cron hits this with header `Authorization: Bearer <CRON_SECRET>`.
 *   We accept either: (a) a valid CRON_SECRET, OR (b) an authenticated
 *   INFRAOS operator (so the route can also be run manually for testing).
 */
import { authorize, json, json401, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { createRenewalDraft } from "@/lib/email-drafts";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

// Days-before-expiry at which we want a draft authored. Drafts are
// authored idempotently per-day so re-running this cron is safe.
const WARN_DAYS = [14, 7, 2];

function isCronAuth(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  // Either: valid Vercel cron secret, OR an authenticated INFRAOS read user.
  if (!isCronAuth(req)) {
    const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
    if (!isCtx(ctx)) return json401("Cron auth required");
  }

  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  // For each tenant, find the latest periodEnd we have on file. If that
  // date falls into a warning window relative to today, author a draft.
  const tenants = await prisma.tenant.findMany({
    where: { lifecycle: { in: ["LIVE", "ONBOARDING", "PROVISIONING", "READY"] } },
    select: {
      id: true, name: true, plan: true, billingCycle: true,
      brokerSupportEmail: true,
    },
  });

  type Outcome = { tenantId: string; action: "created" | "already-drafted" | "no-payment" | "no-recipient" | "out-of-window"; daysToExpiry?: number };
  const results: Outcome[] = [];

  for (const t of tenants) {
    const lastPayment = await prisma.tenantPayment.findFirst({
      where: { tenantId: t.id },
      orderBy: { periodEnd: "desc" },
      select: { periodEnd: true },
    });
    if (!lastPayment) { results.push({ tenantId: t.id, action: "no-payment" }); continue; }

    const msPerDay = 24 * 60 * 60 * 1000;
    const daysToExpiry = Math.round((lastPayment.periodEnd.getTime() - today.getTime()) / msPerDay);
    if (!WARN_DAYS.includes(daysToExpiry)) {
      results.push({ tenantId: t.id, action: "out-of-window", daysToExpiry });
      continue;
    }

    // Choose recipient: brokerSupportEmail if set, else fall back to the
    // tenant's primary admin user.
    let recipientEmail = t.brokerSupportEmail ?? null;
    let recipientName: string | null = null;
    if (!recipientEmail) {
      const admin = await prisma.user.findFirst({
        where: { tenantId: t.id, realm: "BROKER", role: "BROKER_ADMIN" },
        orderBy: { createdAt: "asc" },
        select: { email: true, name: true },
      });
      if (admin) {
        recipientEmail = admin.email;
        recipientName  = admin.name;
      }
    }
    if (!recipientEmail) {
      results.push({ tenantId: t.id, action: "no-recipient", daysToExpiry });
      continue;
    }

    // Idempotency — don't re-author the same draft on retry / re-run.
    const startOfToday = today;
    const startOfTomorrow = new Date(today.getTime() + msPerDay);
    const existing = await prisma.emailDraft.findFirst({
      where: {
        tenantId: t.id,
        kind: "RENEWAL_REMINDER",
        createdAt: { gte: startOfToday, lt: startOfTomorrow },
      },
      select: { id: true },
    });
    if (existing) {
      results.push({ tenantId: t.id, action: "already-drafted", daysToExpiry });
      continue;
    }

    await createRenewalDraft({
      tenant: {
        id: t.id, name: t.name,
        brokerSupportEmail: t.brokerSupportEmail,
        plan: t.plan, billingCycle: t.billingCycle,
      },
      periodEnd: lastPayment.periodEnd,
      daysToExpiry,
      recipientEmail,
      recipientName,
      createdBy: null,
    });

    await audit({
      actorUserId: null,
      actorLabel: "CronJob",
      role: "PROVIDER_ADMIN",
      action: `Renewal-reminder draft authored for ${t.name} (T-${daysToExpiry}d)`,
      targetType: "TENANT",
      targetId: t.id,
      tenantId: t.id,
      severity: "INFO",
      payload: { daysToExpiry, recipientEmail, periodEnd: lastPayment.periodEnd.toISOString() },
    }).catch(() => {});

    results.push({ tenantId: t.id, action: "created", daysToExpiry });
  }

  return json({
    ran: new Date().toISOString(),
    warnDays: WARN_DAYS,
    tenantsConsidered: tenants.length,
    created: results.filter(r => r.action === "created").length,
    alreadyDrafted: results.filter(r => r.action === "already-drafted").length,
    skippedNoPayment: results.filter(r => r.action === "no-payment").length,
    skippedNoRecipient: results.filter(r => r.action === "no-recipient").length,
    results,
  });
}
