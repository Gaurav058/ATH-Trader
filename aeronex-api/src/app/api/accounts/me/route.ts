/**
 * GET /api/accounts/me
 *
 * Returns the authenticated CLIENT user's primary trading account with
 * the metrics the mobile AccountStrip needs (balance, equity, margin, P&L).
 *
 * Open-PnL is computed from open trades summed over the account.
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

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    include: { tenant: true },
  });
  if (!user) return json403("User not found");

  // Resolve primary account.
  let account = user.clientAccountId
    ? await prisma.account.findUnique({ where: { id: user.clientAccountId } })
    : null;
  if (!account && user.tenantId) {
    account = await prisma.account.findFirst({
      where: { tenantId: user.tenantId, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
    });
  }

  if (!account) {
    return json({ error: "no_account" }, { status: 404, headers: CORS_HEADERS });
  }

  // Open P&L = sum of pnl for trades with status='OPEN' on this account.
  const openTrades = await prisma.trade.findMany({
    where: { accountId: account.id, status: "OPEN" },
    select: { pnl: true },
  });
  const openPnL = openTrades.reduce((sum, t) => sum + Number(t.pnl), 0);

  return json(
    {
      id: account.id,
      code: account.id, // human-readable account code = id ("ACC-100045")
      status: account.status,
      type: account.type,
      tenantId: account.tenantId,
      clientId: account.clientId,
      baseCurrency: account.currency,
      leverage: parseLeverage(account.leverage),
      balance: Number(account.balance),
      equity: Number(account.equity),
      openPnL,
      marginUsed: Number(account.balance) - Number(account.freeMargin),
      marginLevel: account.marginLevel == null ? null : Number(account.marginLevel),
      positionMode: "HEDGING",
    },
    { headers: CORS_HEADERS },
  );
}

function parseLeverage(s: string): number {
  // "1:100" → 100. Fallback to 100 if unparseable.
  const m = s.match(/^1:(\d+)$/);
  return m ? Number(m[1]) : 100;
}
