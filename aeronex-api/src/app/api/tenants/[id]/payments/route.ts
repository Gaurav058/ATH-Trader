/**
 * GET  /api/tenants/:id/payments
 *   → list this tenant's TenantPayment history, newest first.
 *
 * POST /api/tenants/:id/payments
 *   body: {
 *     amount: number, currency?: string, method: PaymentMethod,
 *     reference?: string, periodStart: ISO date, periodEnd: ISO date,
 *     notes?: string
 *   }
 *   → record a new payment captured by an InfraOS operator.
 *
 * RBAC:
 *   GET  → INFRAOS_READ
 *   POST → INFRAOS_WRITE
 *
 * Notes:
 *   - Per the R4 spec, payments are NOT collected by the platform; an
 *     InfraOS operator records what a broker has paid out-of-band.
 *     There is no receipt URL — that field was deliberately removed
 *     from the schema.
 *   - periodEnd is what the renewal-reminder cron reads to decide when
 *     to draft a pre-expiry email (R4 + R5 interplay).
 */
import {
  authorize, json, json400, json404,
  INFRAOS_READ, INFRAOS_WRITE, isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

export async function GET(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
  if (!isCtx(ctx)) return ctx;

  const tenant = await prisma.tenant.findUnique({
    where: { id },
    select: { id: true, name: true, billingCycle: true },
  });
  if (!tenant) return json404("Tenant not found");

  const payments = await prisma.tenantPayment.findMany({
    where: { tenantId: id },
    orderBy: [{ periodEnd: "desc" }, { uploadedAt: "desc" }],
    take: 200,
  });
  // amount is a Prisma.Decimal — coerce to string for JSON safety.
  type PaymentRow = (typeof payments)[number];
  const safe = payments.map((p: PaymentRow) => ({ ...p, amount: p.amount.toString() }));
  return json({ tenant, payments: safe });
}

const PostBody = z.object({
  amount:      z.number().positive().max(1_000_000_000),
  currency:    z.string().regex(/^[A-Z]{3}$/, "3-letter ISO 4217 code").optional(),
  method:      z.enum(["BANK_TRANSFER", "WIRE", "CARD", "CRYPTO", "CASH", "OTHER"]),
  reference:   z.string().min(1).max(200).optional(),
  periodStart: z.string().refine(s => !isNaN(Date.parse(s)), "Invalid periodStart"),
  periodEnd:   z.string().refine(s => !isNaN(Date.parse(s)), "Invalid periodEnd"),
  notes:       z.string().max(2000).optional(),
});

export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;

  const parsed = PostBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const body = parsed.data;

  const tenant = await prisma.tenant.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!tenant) return json404("Tenant not found");

  const periodStart = new Date(body.periodStart);
  const periodEnd   = new Date(body.periodEnd);
  if (periodEnd <= periodStart) return json400("periodEnd must be after periodStart");

  const payment = await prisma.tenantPayment.create({
    data: {
      tenantId: id,
      amount: body.amount,
      currency: body.currency ?? "USD",
      method: body.method,
      reference: body.reference ?? null,
      uploadedById: ctx.userId,
      periodStart,
      periodEnd,
      notes: body.notes ?? null,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: "InfraOS",
    role: ctx.role,
    action: `Payment recorded for ${tenant.name}: ${body.currency ?? "USD"} ${body.amount} via ${body.method}`,
    targetType: "TENANT_PAYMENT",
    targetId: payment.id,
    tenantId: id,
    severity: "INFO",
    payload: {
      amount: body.amount,
      currency: body.currency ?? "USD",
      method: body.method,
      reference: body.reference ?? null,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    },
  }).catch(() => {});

  return json({ ...payment, amount: payment.amount.toString() }, { status: 201 });
}
