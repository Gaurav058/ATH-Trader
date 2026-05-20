import { authorize, json, json400, json403, json404, BROKER_ADMIN, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { recordTransaction } from "@/lib/money";
import { requireStepUp } from "@/lib/step-up";
import { z } from "zod";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const w = await prisma.withdrawal.findUnique({
    where: { id },
    include: { account: { include: { client: { select: { id: true, code: true, name: true, email: true } } } } },
  });
  if (!w) return json404("Withdrawal not found");
  if (w.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  if (ctx.realm === "CLIENT") {
    const u = await prisma.user.findUnique({ where: { id: ctx.userId } });
    if (!u || w.account.client?.email !== u.email) return json403("Not your withdrawal");
  }
  return json(w);
}

const Patch = z.object({
  action: z.enum(["approve", "reject", "settle", "fail", "cancel"]),
  reason: z.string().max(500).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: [...BROKER_ADMIN], requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;

  const parsed = Patch.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { action, reason } = parsed.data;

  const w = await prisma.withdrawal.findUnique({ where: { id } });
  if (!w || w.tenantId !== ctx.tenantId) return json404("Withdrawal not found");

  if (action === "approve") {
    if (w.status !== "PENDING") return json400(`Cannot approve from ${w.status}`);
    const stepUpRes = requireStepUp(req, ctx.userId, `withdrawal:approve:${w.id}`);
    if (stepUpRes) return stepUpRes;
    // G4 (Phase 2D) — Same-actor approval forbidden (4-eyes / dual control).
    if (w.submittedBy && w.submittedBy === ctx.userId) {
      return json403("This withdrawal requires a different approver (4-eyes control).");
    }
    const updated = await prisma.$transaction(async (tx) => {
      await recordTransaction(tx, {
        tenantId:  w.tenantId,
        accountId: w.accountId,
        kind:      "WITHDRAWAL",
        amount:    -Number(w.amount),
        currency:  w.currency,
        refType:   "Withdrawal",
        refId:     w.id,
        description: `Withdrawal approved · ${w.method}`,
      });
      return tx.withdrawal.update({
        where: { id: w.id },
        data: { status: "APPROVED", reviewedBy: ctx.userId, reviewedAt: new Date() },
      });
    }).catch((e: Error) => ({ _error: e.message }));
    if ("_error" in updated) return json400(updated._error);
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Withdrawal approved · ${Number(w.amount)} ${w.currency}`,
      targetType: "WITHDRAWAL", targetId: w.id, tenantId: w.tenantId, severity: "CRIT",
    });
    return json(updated);
  }

  if (action === "reject") {
    if (w.status !== "PENDING") return json400(`Cannot reject from ${w.status}`);
    const updated = await prisma.withdrawal.update({
      where: { id: w.id },
      data: { status: "REJECTED", reviewedBy: ctx.userId, reviewedAt: new Date(), rejectReason: reason ?? null },
    });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Withdrawal rejected${reason ? ` · ${reason}` : ""}`,
      targetType: "WITHDRAWAL", targetId: w.id, tenantId: w.tenantId, severity: "WARN",
    });
    return json(updated);
  }

  if (action === "settle" || action === "fail") {
    if (w.status !== "APPROVED") return json400(`Cannot ${action} from ${w.status}`);
    const next = action === "settle" ? "SETTLED" : "FAILED";
    // On FAIL, credit funds back to the account
    if (next === "FAILED") {
      await prisma.$transaction(async (tx) => {
        await recordTransaction(tx, {
          tenantId: w.tenantId, accountId: w.accountId, kind: "CREDIT_ADJUSTMENT",
          amount: Number(w.amount), currency: w.currency,
          refType: "Withdrawal", refId: w.id, description: "Withdrawal settlement failed — reversed",
        });
        await tx.withdrawal.update({ where: { id: w.id }, data: { status: next } });
      });
    } else {
      await prisma.withdrawal.update({ where: { id: w.id }, data: { status: next } });
    }
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Withdrawal ${next.toLowerCase()}`,
      targetType: "WITHDRAWAL", targetId: w.id, tenantId: w.tenantId,
      severity: next === "FAILED" ? "CRIT" : "INFO",
    });
    return json({ ok: true, status: next });
  }

  if (action === "cancel") {
    if (w.status !== "PENDING") return json400("Only pending withdrawals can be cancelled");
    const updated = await prisma.withdrawal.update({ where: { id: w.id }, data: { status: "CANCELED" } });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Withdrawal cancelled · ${Number(w.amount)} ${w.currency}${reason ? ` · ${reason}` : ""}`,
      targetType: "WITHDRAWAL", targetId: w.id, tenantId: w.tenantId,
      severity: "INFO",
    });
    return json(updated);
  }

  return json400("Unknown action");
}
