/**
 * GET /api/exports/monthly?month=YYYY-MM
 *   → returns a CSV (Excel-compatible) with the monthly InfraOS report:
 *       Sheet 1: Tenants snapshot (id, name, plan, lifecycle, payment, domain status, billing cycle, support engineer)
 *       Sheet 2: Payments recorded in that calendar month (tenant, amount, currency, method, period covered, recorded-at)
 *       Sheet 3: Email-draft activity in that calendar month (kind, status, tenant, to-email, created/sent timestamps)
 *
 * We emit a multipart CSV by stuffing the three "sheets" into one file
 * separated by `\n\n## <sheet name> ##\n\n` blocks. Excel handles this
 * gracefully — each block parses as its own table. A future upgrade
 * (adding `exceljs`) can swap this for a real .xlsx workbook without
 * changing the route URL.
 *
 * RBAC: INFRAOS_READ.
 */
import { authorize, json400, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "string" ? v : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function row(cells: unknown[]): string {
  return cells.map(csvEscape).join(",");
}

function parseMonth(s: string | null): { start: Date; end: Date; label: string } | null {
  // Accept YYYY-MM. Default to current month if missing.
  const fallback = new Date();
  const yyyyMm = s && /^\d{4}-\d{2}$/.test(s)
    ? s
    : `${fallback.getUTCFullYear()}-${String(fallback.getUTCMonth() + 1).padStart(2, "0")}`;
  const [y, m] = yyyyMm.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return null;
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end   = new Date(Date.UTC(y, m, 1));
  return { start, end, label: yyyyMm };
}

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const parsed = parseMonth(url.searchParams.get("month"));
  if (!parsed) return json400("month must be YYYY-MM (e.g. 2026-05)");
  const { start, end, label } = parsed;

  // ── Sheet 1: Tenant snapshot ───────────────────────────────
  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true, name: true, legalEntity: true, plan: true, billingCycle: true,
      environment: true, lifecycle: true, payment: true, region: true,
      brokerPortalHost: true, clientPortalHost: true, domainStatus: true,
      supportEngineer: true, createdAt: true,
    },
  });

  // ── Sheet 2: Payments recorded in this month ───────────────
  const payments = await prisma.tenantPayment.findMany({
    where: { uploadedAt: { gte: start, lt: end } },
    orderBy: { uploadedAt: "asc" },
    include: { tenant: { select: { id: true, name: true } } },
  });

  // ── Sheet 3: Email-draft activity in this month ───────────
  const drafts = await prisma.emailDraft.findMany({
    where: { createdAt: { gte: start, lt: end } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, tenantId: true, kind: true, status: true,
      toEmail: true, subject: true, createdAt: true, sentAt: true,
    },
  });

  // ── Stitch the workbook ────────────────────────────────────
  const out: string[] = [];

  out.push(`## AVORA CAPITAL Monthly Report — ${label} ##`);
  out.push(`Generated at,${new Date().toISOString()}`);
  out.push(`Tenants total,${tenants.length}`);
  out.push(`Payments this month,${payments.length}`);
  out.push(`Email drafts this month,${drafts.length}`);
  out.push("");

  out.push("## Tenants ##");
  out.push(row(["TenantId", "Name", "LegalEntity", "Plan", "BillingCycle", "Env", "Lifecycle", "Payment", "Region", "BrokerHost", "ClientHost", "DomainStatus", "SupportEngineer", "CreatedAt"]));
  for (const t of tenants) {
    out.push(row([
      t.id, t.name, t.legalEntity, t.plan, t.billingCycle, t.environment,
      t.lifecycle, t.payment, t.region,
      t.brokerPortalHost ?? "", t.clientPortalHost ?? "", t.domainStatus,
      t.supportEngineer ?? "", t.createdAt.toISOString(),
    ]));
  }
  out.push("");

  out.push("## Payments ##");
  out.push(row(["TenantId", "TenantName", "Amount", "Currency", "Method", "Reference", "PeriodStart", "PeriodEnd", "RecordedAt", "Notes"]));
  for (const p of payments) {
    out.push(row([
      p.tenantId, p.tenant?.name ?? "",
      p.amount.toString(), p.currency, p.method, p.reference ?? "",
      p.periodStart.toISOString().slice(0, 10),
      p.periodEnd.toISOString().slice(0, 10),
      p.uploadedAt.toISOString(),
      p.notes ?? "",
    ]));
  }
  out.push("");

  out.push("## Email Drafts ##");
  out.push(row(["DraftId", "TenantId", "Kind", "Status", "ToEmail", "Subject", "CreatedAt", "SentAt"]));
  for (const d of drafts) {
    out.push(row([
      d.id, d.tenantId ?? "", d.kind, d.status, d.toEmail, d.subject,
      d.createdAt.toISOString(),
      d.sentAt ? d.sentAt.toISOString() : "",
    ]));
  }
  out.push("");

  const csv = out.join("\n");
  const filename = `avora-capital-monthly-${label}.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
