import { prisma } from "@/lib/prisma";
import { floatingPnl } from "@/lib/pricing";
import { audit } from "@/lib/audit";
import { recordTransaction } from "@/lib/money";

/**
 * Parses a leverage string like "1:100" into the numeric ratio (100). Falls
 * back to 100 when unparseable.
 */
export function parseLeverage(l: string | null | undefined): number {
  if (!l) return 100;
  const m = /(\d+)\s*:\s*(\d+)/.exec(l);
  if (m) {
    const [, a, b] = m;
    const lev = Number(b) / Math.max(1, Number(a));
    return isFinite(lev) && lev > 0 ? lev : 100;
  }
  const n = Number(l);
  return isFinite(n) && n > 0 ? n : 100;
}

/**
 * Recompute equity, freeMargin, and marginLevel for every account in a tenant
 * (or all tenants if tenantId is omitted), using live Quote data + the tenant's
 * risk policy. Optionally auto-liquidates the worst open trade on each account
 * whose marginLevel falls below stopOutLevel when the tenant has autoLiquidate
 * enabled.
 *
 * Returns a summary with counts of accounts touched and trades liquidated.
 */
export async function recomputeMargins(opts?: { tenantId?: string; autoLiquidate?: boolean }): Promise<{
  tenantsScanned: number;
  accountsUpdated: number;
  marginCalls: number;
  stopOuts: number;
  liquidated: number;
}> {
  const tenants = await prisma.tenant.findMany({
    where: opts?.tenantId ? { id: opts.tenantId } : {},
    select: {
      id: true, name: true,
      marginCallLevel: true, stopOutLevel: true,
      autoLiquidate: true, autoFreezeOnBreach: true,
    },
  });

  let accountsUpdated = 0, marginCalls = 0, stopOuts = 0, liquidated = 0;

  for (const t of tenants) {
    const openTrades = await prisma.trade.findMany({
      where: { tenantId: t.id, status: "OPEN" },
      select: { id: true, accountId: true, symbol: true, side: true, volume: true, openPrice: true },
    });
    const pnlMap = await floatingPnl(openTrades as unknown as Array<{id:string;symbol:string;side:"BUY"|"SELL";volume:number;openPrice:number}>);

    const accounts = await prisma.account.findMany({
      where: { tenantId: t.id },
      select: { id: true, balance: true, leverage: true, status: true },
    });

    for (const a of accounts) {
      const accTrades = openTrades.filter((tr) => tr.accountId === a.id);
      const floating = accTrades.reduce((s, tr) => s + (pnlMap[tr.id]?.pnl ?? 0), 0);
      const equity = Number(a.balance) + floating;

      // Used margin ≈ Σ(volume × openPrice) / leverage
      const lev = parseLeverage(a.leverage);
      const usedMargin = accTrades.reduce((s, tr) => s + (Number(tr.volume) * Number(tr.openPrice)) / lev, 0);
      const freeMargin = equity - usedMargin;
      const marginLevel = usedMargin > 0 ? (equity / usedMargin) * 100 : null;

      await prisma.account.update({
        where: { id: a.id },
        data: { equity, freeMargin, marginLevel: marginLevel !== null ? Number(marginLevel.toFixed(2)) : null },
      });
      accountsUpdated += 1;

      if (marginLevel !== null && marginLevel < t.marginCallLevel) marginCalls += 1;
      if (marginLevel !== null && marginLevel < t.stopOutLevel) {
        stopOuts += 1;
        if (opts?.autoLiquidate && t.autoLiquidate && a.status === "ACTIVE" && accTrades.length > 0) {
          // Close the single worst trade to release margin
          const worst = accTrades
            .map((tr) => ({ ...tr, pnl: pnlMap[tr.id]?.pnl ?? 0 }))
            .sort((a, b) => a.pnl - b.pnl)[0];
          if (worst) {
            const mark = pnlMap[worst.id]?.mark ?? Number(worst.openPrice);
            await prisma.$transaction(async (tx) => {
              await tx.trade.update({
                where: { id: worst.id },
                data: { status: "CLOSED", closedAt: new Date(), pnl: worst.pnl },
              });
              await recordTransaction(tx, {
                tenantId: t.id, accountId: a.id, kind: "TRADE_PNL",
                amount: worst.pnl, refType: "Trade", refId: worst.id,
                description: `AUTO-LIQ · ${worst.symbol} · mark ${mark}`,
              });
            });
            await audit({
              actorLabel: "risk-engine", role: "SYSTEM",
              action: "TRADE_AUTO_LIQUIDATE", targetType: "Trade", targetId: worst.id,
              tenantId: t.id, severity: "CRIT",
              payload: { accountId: a.id, mark, pnl: worst.pnl, marginLevel },
            });
            liquidated += 1;
          }
        }
        if (t.autoFreezeOnBreach && a.status === "ACTIVE") {
          await prisma.account.update({ where: { id: a.id }, data: { status: "FROZEN" } });
          await audit({
            actorLabel: "risk-engine", role: "SYSTEM",
            action: "ACCOUNT_AUTO_FREEZE", targetType: "Account", targetId: a.id,
            tenantId: t.id, severity: "CRIT",
            payload: { marginLevel, stopOutLevel: t.stopOutLevel },
          });
        }
      }
    }
  }

  return { tenantsScanned: tenants.length, accountsUpdated, marginCalls, stopOuts, liquidated };
}
