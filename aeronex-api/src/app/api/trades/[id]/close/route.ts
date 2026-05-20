import { authorize, json, json400, json403, json404, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { recordTransaction } from "@/lib/money";
import { contractSizeFor, marketPriceFor, computePnl } from "@/lib/pricing";
import { DEFAULT_STALE_AFTER_MS } from "@/lib/market-data/types";
import { z } from "zod";

const CloseBody = z.object({
  closePrice: z.number().positive().optional(),
  volume: z.number().positive().optional(),
});

/**
 * POST /api/trades/[id]/close
 * If `closePrice` is omitted we pull the market mark from the Quote model.
 * Realised P/L is posted to the account as a TRADE_PNL ledger entry in the
 * same DB transaction that flips the Trade to CLOSED.
 */
export async function POST(req: Request, ctxParams: { params: Promise<{ id: string }> }) {
  const { id } = await ctxParams.params;
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    roles: [...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const parsed = CloseBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const trade = await prisma.trade.findUnique({
    where: { id },
    include: { account: { include: { client: { select: { email: true } } } } },
  });
  if (!trade) return json404("Trade not found");
  if (trade.tenantId !== ctx.tenantId) return json403("Out of tenant scope");
  if (trade.status !== "OPEN") return json400("Trade not open");

  if (ctx.realm === "CLIENT") {
    if (trade.account.client?.email !== ctx.email) return json403("Not your trade");
  }

  // Resolve close price: body override > market book > openPrice fallback
  let closePrice = parsed.data.closePrice;
  let priceSource: "client" | "market" | "fallback" = "client";
  if (closePrice == null) {
    const action = trade.side === "BUY" ? "close-buy" : "close-sell";
    const mark = await marketPriceFor(trade.symbol, action);
    if (mark != null) { closePrice = mark; priceSource = "market"; }
    else              { closePrice = Number(trade.openPrice); priceSource = "fallback"; }
  }

  // G14 (Phase 2D) — Stale-quote close policy: AUDIT-AND-ALLOW.
  // For opens we hard-block on a stale quote (no entry on bad data). For
  // closes the user has an existing position they may need to exit even if
  // the feed is degraded — blocking would strand them. We therefore allow
  // the close but tag the audit row WARN with the staleness so downstream
  // controls can review/replay if needed.
  let quoteStaleMs: number | null = null;
  let quoteStale = false;
  if (priceSource === "market") {
    const quote = await prisma.quote.findUnique({ where: { symbol: trade.symbol } });
    if (quote) {
      quoteStaleMs = Date.now() - new Date(quote.updatedAt).getTime();
      quoteStale = quoteStaleMs > DEFAULT_STALE_AFTER_MS;
    }
  }

  const contractSize = await contractSizeFor(trade.symbol);
  const tradeVolume = Number(trade.volume);
  const closeVolume = parsed.data.volume ?? tradeVolume;
  if (closeVolume > tradeVolume) return json400("Close volume exceeds open volume");

  const pnl = computePnl({
    side: trade.side,
    volume: closeVolume,
    openPrice: Number(trade.openPrice),
    closePrice,
    contractSize,
  });

  const isPartial = closeVolume < tradeVolume;
  const remainingVolume = +(tradeVolume - closeVolume).toFixed(2);

  const result = await prisma.$transaction(async (tx) => {
    // Book the realised P/L against the cash balance
    await recordTransaction(tx, {
      tenantId:  trade.tenantId,
      accountId: trade.accountId,
      kind:      "TRADE_PNL",
      amount:    pnl,
      refType:   "Trade",
      refId:     trade.id,
      description: `${isPartial ? "Partial close" : "Close"} ${trade.symbol} ${trade.side} ${closeVolume} @ ${closePrice} (${priceSource})`,
    });

    if (isPartial) {
      return tx.trade.update({
        where: { id },
        data: { volume: remainingVolume },
      });
    }

    return tx.trade.update({
      where: { id },
      data: { status: "CLOSED", closedAt: new Date(), pnl, closePrice },
    });
  }).catch((e: Error) => ({ _error: e.message }));
  if ("_error" in result) return json400(result._error);

  // G14 (Phase 2D) — surface stale-quote in the action text and elevate
  // severity to WARN so it stands out in the audit stream. Large-P&L WARN
  // still wins over INFO for ordinary closes.
  const staleTag = quoteStale && quoteStaleMs != null
    ? ` · STALE_QUOTE(${quoteStaleMs}ms)`
    : "";
  const severity: "INFO" | "WARN" | "CRIT" =
    quoteStale || Math.abs(pnl) > 10_000 ? "WARN" : "INFO";

  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm, role: ctx.role,
    action: isPartial
      ? `Trade partially closed: ${trade.symbol} ${trade.side} ${closeVolume} @ ${closePrice} · P/L ${pnl.toFixed(2)} · ${priceSource}${staleTag}`
      : `Trade closed: ${trade.symbol} ${trade.side} ${tradeVolume} @ ${closePrice} · P/L ${pnl.toFixed(2)} · ${priceSource}${staleTag}`,
    targetType: "TRADE", targetId: id, tenantId: ctx.tenantId!,
    severity,
  });
  return json({
    ...result,
    closePrice,
    pnl,
    priceSource,
    contractSize,
    partial: isPartial,
    closedVolume: closeVolume,
    remainingVolume,
    quoteStale,
    quoteStaleMs,
  });
}
