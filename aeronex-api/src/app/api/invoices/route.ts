import { authorize, json, INFRAOS_READ, INFRAOS_WRITE, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const payment = url.searchParams.get("payment") ?? undefined;
  const envHeader = req.headers.get("x-environment");
  const envFilter = envHeader && ["PROD", "STAGE", "DEV"].includes(envHeader) ? envHeader : undefined;
  const xTenantId = req.headers.get("x-tenant-id") ?? undefined;

  // Broker sees only their own invoices; INFRAOS can pin via X-Tenant-Id header
  const tenantFilter =
    ctx.realm === "BROKER" && ctx.tenantId ? ctx.tenantId
    : ctx.realm === "INFRAOS" && xTenantId ? xTenantId
    : undefined;

  const where = {
    ...(tenantFilter ? { tenantId: tenantFilter } : {}),
    ...(payment ? { payment: payment as never } : {}),
    ...(envFilter ? { tenant: { environment: envFilter as never } } : {}),
  };
  const invoices = await prisma.invoice.findMany({
    where,
    orderBy: { dueAt: "desc" },
    include: { tenant: { select: { id: true, name: true } } },
  });
  return json(invoices);
}

/** POST /api/invoices — Run invoice cycle: generates new invoices for all active tenants */
export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const tenants = await prisma.tenant.findMany({
    where: { lifecycle: { in: ["LIVE", "RESTRICTED"] } },
    select: { id: true, name: true, plan: true },
  });

  const now = new Date();
  const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const dueAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days

  // Load plan pricing from database; fall back to hardcoded defaults only if DB plans not yet seeded
  const dbPlans = await prisma.subscriptionPlan.findMany({ where: { isActive: true } });
  const planAmounts: Record<string, number> = {};
  if (dbPlans.length > 0) {
    for (const p of dbPlans) planAmounts[p.code] = Number(p.monthlyPrice);
  } else {
    // Fallback defaults — only used if SubscriptionPlan table is empty
    Object.assign(planAmounts, { STANDARD: 5200, PRO: 9750, ENTERPRISE: 38500, CUSTOM: 15000 });
  }
  let created = 0;

  for (const t of tenants) {
    const existing = await prisma.invoice.findFirst({ where: { tenantId: t.id, period } });
    if (!existing) {
      const id = `INV-${period.replace("-", "")}-${String(created + 1).padStart(3, "0")}`;
      await prisma.invoice.create({
        data: { id, tenantId: t.id, period, amount: planAmounts[t.plan] ?? 5200, payment: "DUE_SOON", dueAt },
      });
      created++;
    }
  }

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: `Invoice cycle completed: ${created} new invoices for period ${period}`,
    targetType: "SYSTEM", targetId: "invoice-cycle",
    severity: "INFO",
  });

  return json({ ok: true, message: `Invoice cycle complete — ${created} invoices generated`, period, created });
}
