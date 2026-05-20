import { authorize, json, json400, json403, json404, BROKER_ADMIN, BROKER_READ, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { recordTransaction } from "@/lib/money";
import { z } from "zod";

const Patch = z.object({
  action: z.enum(["approve", "reject", "cancel"]),
  reason: z.string().max(500).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...BROKER_ADMIN],
  });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;
  const xfer = await prisma.internalTransfer.findUnique({
    where: { id },
    include: {
      fromAccount: { include: { client: { select: { id: true, code: true, name: true } } } },
      toAccount:   { include: { client: { select: { id: true, code: true, name: true } } } },
    },
  });
  if (!xfer) return json404("Transfer not found");
  if (ctx.realm === "BROKER" && xfer.tenantId !== ctx.tenantId) return json404("Transfer not found");
  return json(xfer);
}

/**
 * PATCH /api/money/transfers/[id]
 * Broker admins approve or reject PENDING cross-client transfers.
 * Same-client transfers are auto-approved at creation time and cannot be
 * patched here.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: [...BROKER_ADMIN], requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;

  const parsed = Patch.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { action, reason } = parsed.data;

  const xfer = await prisma.internalTransfer.findUnique({ where: { id } });
  if (!xfer || xfer.tenantId !== ctx.tenantId) return json404("Transfer not found");

  if (action === "approve") {
    if (xfer.status !== "PENDING") return json400(`Cannot approve from ${xfer.status}`);
    // G4 (Phase 2D) — Same-actor approval forbidden (4-eyes / dual control).
    if (xfer.submittedBy && xfer.submittedBy === ctx.userId) {
      return json403("This transfer requires a different approver (4-eyes control).");
    }

    // Re-check balance at approval time
    const from = await prisma.account.findUnique({ where: { id: xfer.fromAccountId } });
    if (!from) return json400("Source account missing");
    if (Number(from.balance) < Number(xfer.amount)) return json400("Insufficient balance on source account");

    const amount = Number(xfer.amount);
    const updated = await prisma.$transaction(async (tx) => {
      await recordTransaction(tx, {
        tenantId:  xfer.tenantId,
        accountId: xfer.fromAccountId,
        kind:      "TRANSFER_OUT",
        amount:    -amount,
        currency:  xfer.currency,
        refType:   "InternalTransfer",
        refId:     xfer.id,
        description: `Transfer out → ${xfer.toAccountId}`,
      });
      await recordTransaction(tx, {
        tenantId:  xfer.tenantId,
        accountId: xfer.toAccountId,
        kind:      "TRANSFER_IN",
        amount:    amount,
        currency:  xfer.currency,
        refType:   "InternalTransfer",
        refId:     xfer.id,
        description: `Transfer in ← ${xfer.fromAccountId}`,
      });
      return tx.internalTransfer.update({
        where: { id: xfer.id },
        data: { status: "APPROVED", reviewedBy: ctx.userId, reviewedAt: new Date() },
      });
    }).catch((e: Error) => ({ _error: e.message }));
    if ("_error" in updated) return json400(updated._error);

    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Cross-client transfer approved · ${amount} ${xfer.currency}`,
      targetType: "INTERNAL_TRANSFER", targetId: xfer.id, tenantId: xfer.tenantId, severity: "CRIT",
    });
    return json(updated);
  }

  if (action === "reject") {
    if (xfer.status !== "PENDING") return json400(`Cannot reject from ${xfer.status}`);
    const updated = await prisma.internalTransfer.update({
      where: { id: xfer.id },
      data: { status: "REJECTED", reviewedBy: ctx.userId, reviewedAt: new Date(), rejectReason: reason ?? null },
    });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Cross-client transfer rejected${reason ? ` · ${reason}` : ""}`,
      targetType: "INTERNAL_TRANSFER", targetId: xfer.id, tenantId: xfer.tenantId, severity: "WARN",
    });
    return json(updated);
  }

  if (action === "cancel") {
    if (xfer.status !== "PENDING") return json400("Only pending transfers can be cancelled");
    return json(await prisma.internalTransfer.update({ where: { id: xfer.id }, data: { status: "CANCELED" } }));
  }

  return json400("Unknown action");
}
