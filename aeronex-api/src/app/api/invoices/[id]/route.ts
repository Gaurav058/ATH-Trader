import { authorize, json, json400, json404, INFRAOS_READ, INFRAOS_WRITE, BROKER_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { z } from "zod";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
  });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { tenant: { select: { id: true, name: true, region: true } } },
  });
  if (!invoice) return json404("Invoice not found");
  if (ctx.realm === "BROKER" && invoice.tenantId !== ctx.tenantId) return json404("Invoice not found");
  return json(invoice);
}

const PatchInvoice = z.object({
  payment: z.enum(["PAID", "DUE_SOON", "GRACE", "OVERDUE", "SUSPENSION_RISK", "SUSPENDED_BILLING"]).optional(),
  action: z.enum(["retry", "send_link"]).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_WRITE });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const parsed = PatchInvoice.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) return json404("Invoice not found");

  const { payment, action: invoiceAction } = parsed.data;
  let message = "";

  if (invoiceAction === "retry") {
    // Retry payment — move overdue back to DUE_SOON
    const newPayment = invoice.payment === "OVERDUE" || invoice.payment === "SUSPENSION_RISK" ? "DUE_SOON" : invoice.payment;
    await prisma.invoice.update({ where: { id }, data: { payment: newPayment as never } });
    message = `Payment retry queued for ${id} — status: ${newPayment}`;
  } else if (invoiceAction === "send_link") {
    message = `Payment link sent for ${id} to tenant ${invoice.tenantId}`;
  } else if (payment) {
    await prisma.invoice.update({ where: { id }, data: { payment, paidAt: payment === "PAID" ? new Date() : undefined } });
    message = `Invoice ${id} payment updated to ${payment}`;
  }

  await audit({
    actorUserId: ctx.userId, actorLabel: "InfraOS", role: ctx.role,
    action: message,
    targetType: "INVOICE", targetId: id, tenantId: invoice.tenantId,
    severity: "INFO",
  });

  const updated = await prisma.invoice.findUnique({ where: { id } });
  return json({ ok: true, message, invoice: updated });
}
