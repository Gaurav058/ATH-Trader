import { authorize, json, json400, json404, isCtx, BROKER_ADMIN } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { recordTransaction } from "@/lib/money";
import { audit } from "@/lib/audit";

export async function GET(req: Request) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_ADMIN, requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const txs = await prisma.transaction.findMany({
    where: { tenantId: ctx.tenantId!, kind: { in: ["CREDIT_ADJUSTMENT", "BONUS"] } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return json(txs);
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_ADMIN, requireTenant: true });
  if (!isCtx(ctx)) return ctx;
  const body = await req.json().catch(() => ({}));
  const { accountId, amount, kind, reason } = body as {
    accountId?: string; amount?: number; kind?: "CREDIT_ADJUSTMENT" | "BONUS"; reason?: string;
  };
  if (!accountId || typeof amount !== "number" || amount === 0) return json400("accountId and non-zero amount required");
  if (kind !== "CREDIT_ADJUSTMENT" && kind !== "BONUS") return json400("kind must be CREDIT_ADJUSTMENT or BONUS");
  if (!reason || reason.trim().length < 6) return json400("reason (>= 6 chars) required");

  const acct = await prisma.account.findFirst({ where: { id: accountId, tenantId: ctx.tenantId! } });
  if (!acct) return json404("Account not found");

  const newBal = await prisma.$transaction(async (tx) => {
    return await recordTransaction(tx, {
      tenantId: ctx.tenantId!, accountId, kind, amount,
      description: `${kind === "BONUS" ? "BONUS" : "CREDIT"} · ${reason}`,
    });
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: kind === "BONUS" ? "MONEY_BONUS" : "MONEY_CREDIT",
    targetType: "Account", targetId: accountId,
    tenantId: ctx.tenantId!, severity: "CRIT",
    payload: { amount, reason, newBalance: newBal },
  });

  return json({ ok: true, balance: newBal });
}
