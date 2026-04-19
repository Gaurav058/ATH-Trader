import { authorize, json, json400, json404, BROKER_READ, INFRAOS_READ, CLIENT_TRADER, isCtx, BROKER_ADMIN, INFRAOS_WRITE } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  if (ctx.realm === "CLIENT") {
    // Resolve the client using the same fallback chain as ticket creation:
    // 1. Find User by ID → use their email
    // 2. Find Client by that email within tenant
    // 3. Fallback: first active Client in the tenant (demo safety net)
    const user = await prisma.user.findUnique({ where: { id: ctx.userId } });
    const emailToSearch = user?.email ?? ctx.email;
    const tenantId = user?.tenantId ?? ctx.tenantId;
    if (!tenantId) return json([]);

    let clientId: string | null = null;

    if (emailToSearch) {
      const client = await prisma.client.findFirst({
        where: { tenantId, email: emailToSearch },
      });
      if (client) clientId = client.id;
    }

    // Fallback: first active client in tenant (demo mode safety net)
    if (!clientId) {
      const fallbackClient = await prisma.client.findFirst({
        where: { tenantId, status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
      });
      if (fallbackClient) clientId = fallbackClient.id;
    }

    if (!clientId) return json([]);

    const accounts = await prisma.account.findMany({
      where: { tenantId, clientId },
      include: { client: { select: { name: true, email: true } } },
    });
    return json(accounts);
  }

  const accounts = await prisma.account.findMany({
    where: { tenantId: ctx.tenantId! },
    include: { client: { select: { code: true, name: true, email: true } } },
    orderBy: { id: "desc" },
  });
  return json(accounts);
}

export async function POST(req: Request) {
  const ctx = await authorize(req, { realms: ["BROKER"], roles: BROKER_ADMIN, requireTenant: true });
  if (!isCtx(ctx)) return ctx;

  const body = await req.json().catch(() => ({}));
  const { clientId, type, server, currency, leverage, status } = body as {
    clientId?: string; type?: string; server?: string; currency?: string; leverage?: string; status?: string;
  };

  if (!clientId) return json400("clientId required");

  // Check max accounts limit (default 3 per client, or per client config)
  const existingAccounts = await prisma.account.count({ where: { clientId } });
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  // Note: maxAccounts was added to schema — run `prisma generate` to update types
  const maxAccounts = (client as Record<string, unknown>)?.maxAccounts as number ?? 3;

  if (existingAccounts >= maxAccounts) {
    return json400(`Maximum trading accounts limit (${maxAccounts}) reached for this client`);
  }

  // Generate account ID in format ACC-XXXXXX
  const randomStr = Math.random().toString(36).substring(2, 8).toUpperCase();
  const account = await prisma.account.create({
    data: {
      id: `ACC-${randomStr}`,
      tenantId: ctx.tenantId!,
      clientId,
      type: (type as "LIVE" | "DEMO" | "IB" | "PAMM" | "MAM") ?? "LIVE",
      server: server ?? "PROD-01",
      currency: currency ?? "USD",
      leverage: leverage ?? "1:100",
      status: (status as "ACTIVE" | "READ_ONLY" | "FROZEN" | "CLOSED") ?? "ACTIVE",
    },
  });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "ACCOUNT_CREATE", targetType: "Account", targetId: account.id,
    tenantId: ctx.tenantId!, severity: "INFO", payload: { clientId, type: account.type },
  });

  return json(account, { status: 201 });
}

export async function DELETE(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "INFRAOS"],
    roles: [...BROKER_ADMIN, ...INFRAOS_WRITE],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const { searchParams } = new URL(req.url);
  const accountId = searchParams.get("id");
  if (!accountId) return json400("id query parameter required");

  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account) return json404("Account not found");
  if (ctx.realm === "BROKER" && account.tenantId !== ctx.tenantId) {
    return json400("Account outside your tenant");
  }

  // Check for open trades before deleting/closing
  const openTrades = await prisma.trade.count({
    where: { accountId, status: { in: ["OPEN", "PENDING"] } },
  });
  if (openTrades > 0) {
    return json400(`Cannot delete account with ${openTrades} open/pending trade(s). Close them first.`);
  }

  // Check for any financial history — if present, soft-delete (set status to CLOSED)
  // instead of hard-deleting, to preserve auditable financial records.
  const [deposits, withdrawals, transactions, closedTrades] = await Promise.all([
    prisma.deposit.count({ where: { accountId } }),
    prisma.withdrawal.count({ where: { accountId } }),
    prisma.transaction.count({ where: { accountId } }),
    prisma.trade.count({ where: { accountId } }), // includes CLOSED trades
  ]);
  const hasFinancialHistory = deposits + withdrawals + transactions + closedTrades > 0;

  if (hasFinancialHistory) {
    // Soft-delete: mark as CLOSED to preserve all financial records
    await prisma.account.update({
      where: { id: accountId },
      data: { status: "CLOSED" },
    });

    await audit({
      actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
      action: "ACCOUNT_SOFT_DELETE", targetType: "Account", targetId: accountId,
      tenantId: ctx.tenantId!, severity: "WARN",
      payload: {
        clientId: account.clientId,
        reason: "Account has financial history — soft-deleted (status → CLOSED)",
        records: { deposits, withdrawals, transactions, closedTrades },
      },
    });

    return json({
      softDeleted: accountId,
      message: `Account closed (not destroyed) — it has ${deposits} deposits, ${withdrawals} withdrawals, ${transactions} transactions, and ${closedTrades} trades on record.`,
    });
  }

  // No financial history — safe to hard-delete
  await prisma.account.delete({ where: { id: accountId } });

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.email, role: ctx.role,
    action: "ACCOUNT_DELETE", targetType: "Account", targetId: accountId,
    tenantId: ctx.tenantId!, severity: "WARN", payload: { clientId: account.clientId },
  });

  return json({ deleted: accountId });
}
