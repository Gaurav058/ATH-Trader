import { authorize, json, json400, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { recordTransaction } from "@/lib/money";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const accountId = url.searchParams.get("accountId");

  // CLIENT realm: restrict to transfers involving this client's accounts
  let clientAccountIds: string[] | undefined;
  if (ctx.realm === "CLIENT") {
    const client = await prisma.client.findFirst({
      where: { email: ctx.email, tenantId: ctx.tenantId! },
      include: { accounts: { select: { id: true } } },
    });
    clientAccountIds = client?.accounts.map((a) => a.id) ?? [];
    if (accountId && !clientAccountIds.includes(accountId)) {
      return json400("Account not found");
    }
  }

  // Build where clause
  const accountFilter = accountId
    ? { OR: [{ fromAccountId: accountId }, { toAccountId: accountId }] }
    : clientAccountIds
      ? { OR: [{ fromAccountId: { in: clientAccountIds } }, { toAccountId: { in: clientAccountIds } }] }
      : {};

  const rows = await prisma.internalTransfer.findMany({
    where: { tenantId: ctx.tenantId!, ...accountFilter },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      fromAccount: { select: { id: true, client: { select: { name: true } } } },
      toAccount:   { select: { id: true, client: { select: { name: true } } } },
    },
  });
  return json(rows);
}

const NewTransfer = z.object({
  fromAccountId: z.string().min(1),
  toAccountId:   z.string().min(1),
  amount:        z.number().positive().max(10_000_000),
});

/**
 * POST /api/money/transfers
 * Internal transfer between two accounts in the same tenant. If both accounts
 * belong to the same client we auto-approve & settle in the same transaction.
 * Otherwise it is held as PENDING for broker review.
 */
export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = NewTransfer.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { fromAccountId, toAccountId, amount } = parsed.data;
  if (fromAccountId === toAccountId) return json400("From and to accounts must differ");

  const [from, to] = await Promise.all([
    prisma.account.findUnique({ where: { id: fromAccountId }, include: { client: { select: { email: true } } } }),
    prisma.account.findUnique({ where: { id: toAccountId } }),
  ]);
  if (!from || !to) return json400("Account not found");
  if (from.tenantId !== ctx.tenantId || to.tenantId !== ctx.tenantId) return json400("Cross-tenant transfers not allowed");

  // ── CLIENT realm: must own the source account ────────────────
  if (ctx.realm === "CLIENT") {
    if (!from.client || from.client.email !== ctx.email) {
      return json400("Source account does not belong to you");
    }
  }

  if (Number(from.balance) < amount) return json400("Insufficient balance on source account");
  if (from.currency !== to.currency) return json400("FX transfers not yet supported");

  const autoApprove = from.clientId === to.clientId;
  const initialStatus = autoApprove ? "APPROVED" : "PENDING";

  const xfer = await prisma.internalTransfer.create({
    data: {
      tenantId: ctx.tenantId!,
      fromAccountId, toAccountId, amount,
      currency: from.currency,
      submittedBy: ctx.userId,
      status: initialStatus,
      reviewedBy: autoApprove ? ctx.userId : null,
      reviewedAt: autoApprove ? new Date() : null,
    },
  });

  if (autoApprove) {
    await prisma.$transaction(async (tx) => {
      await recordTransaction(tx, {
        tenantId: ctx.tenantId!, accountId: fromAccountId, kind: "TRANSFER_OUT",
        amount: -amount, currency: from.currency, refType: "InternalTransfer", refId: xfer.id,
        description: `Transfer out → ${toAccountId}`,
      });
      await recordTransaction(tx, {
        tenantId: ctx.tenantId!, accountId: toAccountId, kind: "TRANSFER_IN",
        amount: amount, currency: to.currency, refType: "InternalTransfer", refId: xfer.id,
        description: `Transfer in ← ${fromAccountId}`,
      });
    });
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Internal transfer · ${amount} ${from.currency} · ${fromAccountId} → ${toAccountId}`,
      targetType: "INTERNAL_TRANSFER", targetId: xfer.id, tenantId: ctx.tenantId!, severity: "WARN",
    });
  } else {
    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
      action: `Cross-client transfer requested · ${amount} ${from.currency}`,
      targetType: "INTERNAL_TRANSFER", targetId: xfer.id, tenantId: ctx.tenantId!, severity: "WARN",
    });
  }

  return json(xfer, { status: 201 });
}
