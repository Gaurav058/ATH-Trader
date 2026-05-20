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
  const dep = await prisma.deposit.findUnique({
    where: { id },
    include: { account: { include: { client: { select: { id: true, code: true, name: true, email: true } } } } },
  });
  if (!dep) return json404("Deposit not found");
  if (dep.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  if (ctx.realm === "CLIENT") {
    const u = await prisma.user.findUnique({ where: { id: ctx.userId } });
    if (!u || dep.account.client?.email !== u.email) return json403("Not your deposit");
  }
  return json(dep);
}

const PatchDeposit = z.object({
  action: z.enum(["approve", "reject", "settle", "fail", "cancel"]),
  reason: z.string().max(500).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: [...BROKER_ADMIN], requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const { id } = await params;

  const parsed = PatchDeposit.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { action, reason } = parsed.data;

  const dep = await prisma.deposit.findUnique({ where: { id } });
  if (!dep || dep.tenantId !== ctx.tenantId) return json404("Deposit not found");

  // Approve = credit the account atomically
  if (action === "approve") {
    if (dep.status !== "PENDING") return json400(`Cannot approve from ${dep.status}`);
    // G5 (Phase 2D) — Deposit approval has the same monetary impact as
    // withdrawal approval and must require the same proof-of-presence.
    // Mirrors the existing withdrawal step-up gate.
    const stepUpRes = requireStepUp(req, ctx.userId, `deposit:approve:${dep.id}`);
    if (stepUpRes) return stepUpRes;
    // G4 (Phase 2D) — Same-actor approval forbidden (4-eyes / dual control).
    // Server-side enforcement; UI shows "Awaiting Countersign" badge.
    if (dep.submittedBy && dep.submittedBy === ctx.userId) {
      return json403("This deposit requires a different approver (4-eyes control).");
    }
    const updated = await prisma.$transaction(async (tx) => {
      await recordTransaction(tx, {
        tenantId:  dep.tenantId,
        accountId: dep.accountId,
        kind:      "DEPOSIT",
        amount:    Number(dep.amount),
        currency:  dep.currency,
        refType:   "Deposit",
        refId:     dep.id,
        description: `Deposit approved · ${dep.method}`,
      });
      return tx.deposit.update({
        where: { id: dep.id },
        data: { status: "APPROVED", reviewedBy: ctx.userId, reviewedAt: new Date() },
      });
    });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Deposit approved · ${Number(dep.amount)} ${dep.currency}`,
      targetType: "DEPOSIT", targetId: dep.id, tenantId: dep.tenantId,
      severity: "WARN",
    });
    return json(updated);
  }

  if (action === "reject") {
    if (dep.status !== "PENDING") return json400(`Cannot reject from ${dep.status}`);
    const updated = await prisma.deposit.update({
      where: { id: dep.id },
      data: { status: "REJECTED", reviewedBy: ctx.userId, reviewedAt: new Date(), rejectReason: reason ?? null },
    });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Deposit rejected${reason ? ` · ${reason}` : ""}`,
      targetType: "DEPOSIT", targetId: dep.id, tenantId: dep.tenantId, severity: "WARN",
    });
    return json(updated);
  }

  if (action === "settle" || action === "fail") {
    if (dep.status !== "APPROVED") return json400(`Cannot ${action} from ${dep.status}`);
    const next = action === "settle" ? "SETTLED" : "FAILED";

    // On FAIL, reverse the balance credit that was applied at approval
    if (next === "FAILED") {
      await prisma.$transaction(async (tx) => {
        await recordTransaction(tx, {
          tenantId: dep.tenantId,
          accountId: dep.accountId,
          kind: "CREDIT_ADJUSTMENT",
          amount: -Number(dep.amount),  // negative to reverse the credit
          currency: dep.currency,
          refType: "Deposit",
          refId: dep.id,
          description: "Deposit settlement failed \u2014 reversal",
        });
        await tx.deposit.update({ where: { id: dep.id }, data: { status: next } });
      });
    } else {
      await prisma.deposit.update({ where: { id: dep.id }, data: { status: next } });
    }

    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Deposit ${next.toLowerCase()}${next === "FAILED" ? " \u2014 balance reversed" : ""}`,
      targetType: "DEPOSIT", targetId: dep.id, tenantId: dep.tenantId,
      severity: next === "FAILED" ? "CRIT" : "INFO",
    });
    return json({ ok: true, status: next });
  }

  if (action === "cancel") {
    if (dep.status !== "PENDING") return json400("Only pending deposits can be cancelled");
    const updated = await prisma.deposit.update({ where: { id: dep.id }, data: { status: "CANCELED" } });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Deposit cancelled · ${Number(dep.amount)} ${dep.currency}${reason ? ` · ${reason}` : ""}`,
      targetType: "DEPOSIT", targetId: dep.id, tenantId: dep.tenantId,
      severity: "INFO",
    });
    return json(updated);
  }

  return json400("Unknown action");
}
