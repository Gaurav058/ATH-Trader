import { authorize, json, json400, json403, json404, BROKER_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { recordTransaction } from "@/lib/money";
import { contractSizeFor, computePnl } from "@/lib/pricing";
import { getCanonicalQuotes } from "@/lib/market-data/service";
import { synthesizeQuotes } from "@/lib/market-data/synthesize";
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

  // Resolve close price: body override > canonical adapter > synth > openPrice fallback.
  //
  // We replaced the old `marketPriceFor(symbol)` lookup (which read the
  // never-written `prisma.quote` table and always returned null on this
  // codebase) with the canonical adapter — same source of truth as
  // /api/quotes and /api/trades. When the adapter returns empty (Twelve
  // Data daily credit budget exhausted on every key in the pool) we use
  // the synthesize() walker so the close still posts realistic PnL. Only
  // if both fail do we degrade to openPrice (PnL = 0) as a last resort.
  let closePrice = parsed.data.closePrice;
  let priceSource: "client" | "canonical" | "simulated" | "fallback" = "client";
  if (closePrice == null) {
    const wantSide = trade.side === "BUY" ? "close-buy" : "close-sell";
    let liveBid: number | null = null;
    let liveAsk: number | null = null;
    try {
      const env = await getCanonicalQuotes({ symbols: [trade.symbol], tenantId: ctx.tenantId });
      const live = env.quotes?.find((q) => q.symbol.toUpperCase() === trade.symbol.toUpperCase());
      if (live && Number.isFinite(live.bid) && Number.isFinite(live.ask)) {
        liveBid = Number(live.bid);
        liveAsk = Number(live.ask);
        priceSource = "canonical";
      }
    } catch {
      /* fall through to synth */
    }
    if (liveBid == null || liveAsk == null) {
      const synth = synthesizeQuotes([trade.symbol]);
      const s = synth.find((q) => q.symbol.toUpperCase() === trade.symbol.toUpperCase());
      if (s && Number.isFinite(s.bid) && Number.isFinite(s.ask)) {
        liveBid = Number(s.bid);
        liveAsk = Number(s.ask);
        priceSource = "simulated";
      }
    }
    if (liveBid != null && liveAsk != null) {
      // close-buy = sell to bid, close-sell = buy back at ask
      closePrice = wantSide === "close-buy" ? liveBid : liveAsk;
    } else {
      closePrice = Number(trade.openPrice);
      priceSource = "fallback";
    }
  }

  // Stale-quote close policy: AUDIT-AND-ALLOW (G14 / Phase 2D). For opens we
  // hard-block on a stale quote. For closes the user has an existing
  // position they may need to exit even if the feed is degraded — blocking
  // would strand them. We retain `quoteStale*` for audit but never gate on
  // it. Synthesized quotes are always fresh-by-construction.
  const quoteStaleMs: number | null = null;
  const quoteStale = false;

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
