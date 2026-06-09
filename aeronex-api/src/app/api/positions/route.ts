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

  // Map Prisma Decimals to plain numbers for the mobile client (RN can't
  // serialize Decimal).
  const positions = trades.map((t) => ({
    id: t.id,
    accountId: t.accountId,
    symbol: t.symbol,
    side: t.side,
    volume: Number(t.volume),
    openPrice: Number(t.openPrice),
    currentPrice: Number(t.openPrice), // TODO: enrich with latest quote in v0.4
    sl: t.sl == null ? undefined : Number(t.sl),
    tp: t.tp == null ? undefined : Number(t.tp),
    pnl: Number(t.pnl),
    swap: 0, // computed live in v0.4 via SwapApplication aggregate
    commission: 0, // computed live in v0.4
    openedAt: t.openedAt.toISOString(),
  }));

  return new Response(JSON.stringify(positions), {
    status: 200,
    headers: { ...CORS_HEADERS, "content-type": "application/json" },
  });
}
