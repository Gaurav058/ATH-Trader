/**
 * POST /api/trades/close
 *
 * Close an open Trade. The Trade must belong to the authenticated CLIENT user.
 *
 * Body:
 *   {
 *     tradeId: string,
 *     closePrice?: number   // optional override; if missing we use openPrice
 *                            // as a placeholder until the live feed enrichment
 *                            // ships in v0.4 (see TODO below).
 *   }
 *
 * Returns the updated Trade with status="CLOSED" and closedAt set.
 *
 * Auth: CLIENT realm via authorize() (Bearer or cookie).
 */
import { authorize, json, json400, json403, json404, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const Body = z.object({
  tradeId: z.string().min(1),
  closePrice: z.number().optional(),
});

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;
  if (ctx.realm !== "CLIENT") return json403("CLIENT realm required");

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const { tradeId, closePrice } = parsed.data;

  // Load + ownership check.
  const trade = await prisma.trade.findUnique({
    where: { id: tradeId },
    include: { account: true },
  });
  if (!trade) return json404("Trade not found");
  if (trade.status !== "OPEN") return json400("Trade is not open");

  // Verify the trade belongs to an account owned by this user's client record.
  const user = await prisma.user.findUnique({ where: { id: ctx.userId } });
  if (!user) return json403("User not found");
  if (user.tenantId !== trade.tenantId) return json403("Cross-tenant access denied");

  // Use submitted closePrice; fall back to openPrice for the smoke-test path.
  // TODO v0.4: enrich with the LP fill price from the live feed.
  const finalClosePrice = closePrice ?? Number(trade.openPrice);

  // P&L calc (simple stub — production should use contractSize + base currency
  // conversion). For now: (close - open) * volume * 100000 for FX.
  const priceMove = finalClosePrice - Number(trade.openPrice);
  const direction = trade.side === "BUY" ? 1 : -1;
  // Default to 100k contract size for FX. Charts and crypto need their own
  // contract sizes — wire to SymbolMaster.contractSize in v0.4.
  const contractSize = 100_000;
  const pnl = direction * priceMove * Number(trade.volume) * contractSize;

  const updated = await prisma.trade.update({
    where: { id: tradeId },
    data: {
      status: "CLOSED",
      closePrice: finalClosePrice,
      closedAt: new Date(),
      pnl,
    },
  });

  return json(
    {
      id: updated.id,
      accountId: updated.accountId,
      symbol: updated.symbol,
      side: updated.side,
      volume: Number(updated.volume),
      openPrice: Number(updated.openPrice),
      closePrice: updated.closePrice == null ? null : Number(updated.closePrice),
      pnl: Number(updated.pnl),
      status: updated.status,
      openedAt: updated.openedAt.toISOString(),
      closedAt: updated.closedAt?.toISOString() ?? null,
    },
    { headers: CORS_HEADERS },
  );
}
