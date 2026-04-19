import { authorize, json, json400, BROKER_ADMIN, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { recordTransaction } from "@/lib/money";
import { contractSizeFor, marketPriceFor, computePnl } from "@/lib/pricing";
import { z } from "zod";

/**
 * POST /api/trades/bulk-close
 * Body: { ids: string[], closePrice?: Record<id, number> }
 * Closes many positions at market using the Quote book (or an optional
 * per-id override). Each trade books a TRADE_PNL ledger entry atomically.
 * Broker-admin only (tenant-scoped).
 */
const Body = z.object({
  ids: z.array(z.string()).min(1).max(500),
  closePrice: z.record(z.number()).optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER"],
    roles: [...BROKER_ADMIN],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const { ids, closePrice = {} } = parsed.data;

  const trades = await prisma.trade.findMany({
    where: { id: { in: ids }, status: "OPEN", tenantId: ctx.tenantId! },
  });

  let closed = 0, totalPnl = 0, skipped = ids.length - trades.length;
  const details: Array<{ id: string; pnl: number; price: number; source: string }> = [];

  for (const t of trades) {
    const override = closePrice[t.id];
    let cp = override;
    let source: "client" | "market" | "fallback" = "client";
    if (cp == null) {
      const mark = await marketPriceFor(t.symbol, t.side === "BUY" ? "close-buy" : "close-sell");
      if (mark != null) { cp = mark; source = "market"; }
      else              { cp = Number(t.openPrice); source = "fallback"; }
    }
    const contractSize = await contractSizeFor(t.symbol);
    const pnl = computePnl({
      side: t.side,
      volume: Number(t.volume),
      openPrice: Number(t.openPrice),
      closePrice: cp,
      contractSize,
    });

    try {
      await prisma.$transaction(async (tx) => {
        await recordTransaction(tx, {
          tenantId: t.tenantId, accountId: t.accountId, kind: "TRADE_PNL", amount: pnl,
          refType: "Trade", refId: t.id,
          description: `Bulk close ${t.symbol} ${t.side} ${t.volume} @ ${cp} (${source})`,
        });
        await tx.trade.update({
          where: { id: t.id },
          data: { status: "CLOSED", closedAt: new Date(), pnl },
        });
      });
      closed++;
      totalPnl += pnl;
      details.push({ id: t.id, pnl, price: cp, source });
    } catch {
      skipped++;
    }
  }

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: `Bulk close · ${closed} trades · P/L ${totalPnl.toFixed(2)}`,
    targetType: "TRADE", targetId: `bulk:${closed}`,
    tenantId: ctx.tenantId ?? null,
    severity: closed > 25 || Math.abs(totalPnl) > 50_000 ? "CRIT" : "WARN",
  });

  return json({ closed, totalPnl, attempted: ids.length, skipped, details });
}
