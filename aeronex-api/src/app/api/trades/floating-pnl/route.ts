import { authorize, json, INFRAOS_READ, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { floatingPnl } from "@/lib/pricing";

/**
 * GET /api/trades/floating-pnl?accountId=...
 * Returns live floating P/L for the current open trades in the tenant (or a
 * specific account). Used by the Open Positions view + margin-level calc.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const accountId = url.searchParams.get("accountId") ?? undefined;

  const clientEmailScope = ctx.realm === "CLIENT" ? ctx.email : null;

  const trades = await prisma.trade.findMany({
    where: {
      tenantId: ctx.tenantId!,
      status: "OPEN",
      ...(accountId ? { accountId } : {}),
      ...(clientEmailScope
        ? { account: { client: { email: clientEmailScope } } }
        : {}),
    },
    select: { id: true, symbol: true, side: true, volume: true, openPrice: true, accountId: true },
  });

  const marks = await floatingPnl(trades);

  const byAccount: Record<string, { floatingPnl: number; marked: number; unmarked: number }> = {};
  let totalPnl = 0;
  for (const t of trades) {
    const m = marks[t.id];
    if (!m) continue;
    totalPnl += m.pnl;
    const bucket = byAccount[t.accountId] ?? (byAccount[t.accountId] = { floatingPnl: 0, marked: 0, unmarked: 0 });
    bucket.floatingPnl += m.pnl;
    if (m.marked) bucket.marked++; else bucket.unmarked++;
  }

  // Fetch account-level balance/margin fields required by AccountStrip
  let balance = 0;
  let equity = 0;
  let freeMargin = 0;
  let marginLevel: number | null = null;
  let marginUsed = 0;

  if (accountId) {
    const acct = await prisma.account.findUnique({
      where: { id: accountId },
      select: { balance: true, equity: true, freeMargin: true, marginLevel: true },
    });
    if (acct) {
      balance = Number(acct.balance);
      equity = Number(acct.equity);
      freeMargin = Number(acct.freeMargin);
      marginLevel = acct.marginLevel != null ? Number(acct.marginLevel) : null;
      marginUsed = equity - freeMargin;
    }
  } else {
    // Aggregate across all accessible accounts for the client scope
    const accountIds = [...new Set(trades.map((t) => t.accountId))];
    if (accountIds.length > 0) {
      const accounts = await prisma.account.findMany({
        where: { id: { in: accountIds } },
        select: { balance: true, equity: true, freeMargin: true },
      });
      for (const a of accounts) {
        balance += Number(a.balance);
        equity += Number(a.equity);
        freeMargin += Number(a.freeMargin);
      }
      marginUsed = equity - freeMargin;
    }
  }

  return json({
    trades: trades.map((t) => ({
      id: t.id,
      symbol: t.symbol,
      side: t.side,
      accountId: t.accountId,
      ...marks[t.id],
    })),
    totalPnl,
    byAccount,
    // Account-level metrics for AccountStrip display
    balance,
    equity,
    freeMargin,
    marginLevel,
    marginUsed,
    positions: trades.length,
  });
}
