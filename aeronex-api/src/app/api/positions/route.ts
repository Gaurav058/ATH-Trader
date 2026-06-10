/**
 * GET /api/positions
 *
 * List the authenticated user's OPEN trades (= open positions) for the
 * given account (defaults to the user's primary account).
 *
 * Query params:
 *   - accountId (optional): scope to a specific account; otherwise picks the
 *     user's `clientAccountId` link, falling back to the first ACTIVE account.
 *
 * Auth: any logged-in TRADER (Bearer or cookie via `authorize`).
 *
 * Consumer: aeronex-mobile-v2 Positions tab.
 */
import { authorize, json, json403, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { floatingPnl } from "@/lib/pricing";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: Request) {
  const ctx = await authorize(req);
  if (!isCtx(ctx)) return ctx;
  if (ctx.realm !== "CLIENT") return json403("CLIENT realm required");

  const url = new URL(req.url);
  const accountIdParam = url.searchParams.get("accountId");

  // Resolve the account to query.
  let accountId: string | null = accountIdParam;
  if (!accountId) {
    const user = await prisma.user.findUnique({ where: { id: ctx.userId } });
    accountId = user?.clientAccountId ?? null;
    if (!accountId && user?.tenantId) {
      const acct = await prisma.account.findFirst({
        where: { tenantId: user.tenantId, status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      accountId = acct?.id ?? null;
    }
  }

  if (!accountId) {
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { ...CORS_HEADERS, "content-type": "application/json" },
    });
  }

  const trades = await prisma.trade.findMany({
    where: { accountId, status: "OPEN" },
    orderBy: { openedAt: "desc" },
  });

  // Live enrichment: currentPrice + pnl from the canonical adapter (with
  // synth fallback), swap from accumulated SwapApplication rows.
  //
  // The user's tenantId comes from the account, not the request context,
  // because /api/positions accepts an explicit ?accountId= that may belong
  // to a different account in the same tenant scope.
  const tenantRow = await prisma.account.findUnique({
    where: { id: accountId },
    select: { tenantId: true },
  });
  const marks = trades.length
    ? await floatingPnl(
        trades.map((t) => ({
          id: t.id,
          symbol: t.symbol,
          side: t.side as "BUY" | "SELL",
          volume: t.volume,
          openPrice: t.openPrice,
        })),
        { tenantId: tenantRow?.tenantId ?? null },
      )
    : {};

  const swapRows = trades.length
    ? await prisma.swapApplication.groupBy({
        by: ["tradeId"],
        where: { tradeId: { in: trades.map((t) => t.id) } },
        _sum: { swapAmt: true },
      })
    : [];
  const swapByTrade = new Map<string, number>();
  for (const r of swapRows) {
    swapByTrade.set(r.tradeId, Number(r._sum.swapAmt ?? 0));
  }

  // Map Prisma Decimals to plain numbers for the mobile client (RN can't
  // serialize Decimal).
  const positions = trades.map((t) => {
    const m = marks[t.id];
    const currentPrice = m?.mark ?? Number(t.openPrice);
    const livePnl = m?.marked ? m.pnl : 0;
    return {
      id: t.id,
      accountId: t.accountId,
      symbol: t.symbol,
      side: t.side,
      volume: Number(t.volume),
      openPrice: Number(t.openPrice),
      currentPrice,
      sl: t.sl == null ? undefined : Number(t.sl),
      tp: t.tp == null ? undefined : Number(t.tp),
      pnl: livePnl,
      swap: swapByTrade.get(t.id) ?? 0,
      commission: 0, // not yet tracked in DB; placeholder field for the UI
      openedAt: t.openedAt.toISOString(),
    };
  });

  return new Response(JSON.stringify(positions), {
    status: 200,
    headers: { ...CORS_HEADERS, "content-type": "application/json" },
  });
}
