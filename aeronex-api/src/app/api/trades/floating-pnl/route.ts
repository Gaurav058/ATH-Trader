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

  // Live floating PnL via canonical adapter + synth fallback (see
  // pricing.ts:floatingPnl). Tenant scoping is forwarded so the multi-key
  // pool resolution respects the InfraOS feed binding.
  const marks = await floatingPnl(trades, { tenantId: ctx.tenantId });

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

  // ── Account-level metrics — COMPUTED LIVE ──────────────────────────────
  //
  // We DO NOT read Account.equity / Account.freeMargin / Account.marginLevel
  // because those columns are denormalized and never written by any code
  // path (verified 2026-06-10). Reads returned stale seed data, so:
  //   • EQUITY        appeared frozen at balance even with floating PnL
  //   • FREE MARGIN   stuck at $0.00
  //   • MARGIN USED   = balance − 0 = balance → 100 % EXPOSURE always
  //   • MARGIN LEVEL  stuck at "—"
  // The fix mirrors the trade-open leverage gate: compute everything from
  // (balance, the OPEN trade set, leverage, contract sizes).
  let balance = 0;
  let equity = 0;
  let freeMargin = 0;
  let marginLevel: number | null = null;
  let marginUsed = 0;

  // Pre-resolve contract sizes for every symbol in the open trade set.
  const openSymbols = [...new Set(trades.map((t) => t.symbol))];
  const symbolMasters = openSymbols.length
    ? await prisma.symbolMaster.findMany({
        where: { code: { in: openSymbols } },
        select: { code: true, contractSize: true },
      })
    : [];
  const cMap = new Map(symbolMasters.map((s) => [s.code, Number(s.contractSize)]));

  // Parse a leverage string like "1:100" → 100. Falls back to 100 if
  // unparseable so we never divide by zero in the marginUsed math.
  const parseLeverage = (s: string): number => {
    const m = (s ?? "").match(/^1:(\d+)$/);
    return m ? Number(m[1]) : 100;
  };

  // usedMargin for a single account, given its open trades + leverage.
  const sumUsedMargin = (
    trs: typeof trades,
    leverage: number,
  ): number => {
    let sum = 0;
    for (const t of trs) {
      const cs = cMap.get(t.symbol) ?? 100_000; // FX-safe default
      sum += (Number(t.volume) * cs * Number(t.openPrice)) / leverage;
    }
    return sum;
  };

  if (accountId) {
    const acct = await prisma.account.findUnique({
      where: { id: accountId },
      select: { balance: true, leverage: true },
    });
    if (acct) {
      balance = Number(acct.balance);
      const leverage = parseLeverage(acct.leverage);
      const accountTrades = trades.filter((t) => t.accountId === accountId);
      const accountPnl = accountTrades.reduce((s, t) => s + (marks[t.id]?.pnl ?? 0), 0);

      equity = balance + accountPnl;
      marginUsed = sumUsedMargin(accountTrades, leverage);
      freeMargin = Math.max(0, equity - marginUsed);
      marginLevel = marginUsed > 0 ? (equity / marginUsed) * 100 : null;
    }
  } else {
    // Aggregate across all accessible accounts for the client scope.
    const accountIds = [...new Set(trades.map((t) => t.accountId))];
    if (accountIds.length > 0) {
      const accounts = await prisma.account.findMany({
        where: { id: { in: accountIds } },
        select: { id: true, balance: true, leverage: true },
      });
      for (const a of accounts) {
        const accountTrades = trades.filter((t) => t.accountId === a.id);
        const accountPnl = accountTrades.reduce((s, t) => s + (marks[t.id]?.pnl ?? 0), 0);
        const leverage = parseLeverage(a.leverage);
        const aBalance = Number(a.balance);
        const aEquity = aBalance + accountPnl;
        const aUsed = sumUsedMargin(accountTrades, leverage);
        balance += aBalance;
        equity += aEquity;
        marginUsed += aUsed;
      }
      freeMargin = Math.max(0, equity - marginUsed);
      marginLevel = marginUsed > 0 ? (equity / marginUsed) * 100 : null;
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
    // Account-level metrics for AccountStrip display — all LIVE.
    balance: +balance.toFixed(2),
    equity: +equity.toFixed(2),
    freeMargin: +freeMargin.toFixed(2),
    marginLevel: marginLevel != null ? +marginLevel.toFixed(2) : null,
    marginUsed: +marginUsed.toFixed(2),
    positions: trades.length,
  });
}
