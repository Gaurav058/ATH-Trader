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
  //
  // Hard requirement (verified 2026-06-10 against /api/trades POST):
  // the returned account MUST belong to the authenticated user's Client
  // record (matched by email, case-insensitive). The trade endpoint
  // re-checks this and 400s with "Account does not belong to the
  // authenticated client" if the request lands with a foreign accountId.
  // Without the email filter, the fallback `findFirst({ tenantId, ACTIVE })`
  // returns the oldest active account in the tenant — which on multi-client
  // tenants (BRK-1001 has both Gaurav's live account and historical demo
  // accounts) is frequently NOT the caller's account.
  let account = user.clientAccountId
    ? await prisma.account.findUnique({ where: { id: user.clientAccountId } })
    : null;
  // Defence-in-depth: even when clientAccountId IS set, verify it points at
  // an account whose client.email matches user.email. A stale clientAccountId
  // (e.g. inherited from a demo signup that was later reassigned) would
  // otherwise sail through.
  if (account) {
    const clientRow = await prisma.client.findUnique({
      where: { id: account.clientId },
      select: { email: true },
    });
    if (
      !clientRow ||
      clientRow.email.toLowerCase() !== (user.email ?? "").toLowerCase()
    ) {
      account = null;
    }
  }
  if (!account && user.tenantId && user.email) {
    account = await prisma.account.findFirst({
      where: {
        tenantId: user.tenantId,
        status: "ACTIVE",
        // Postgres: collation-insensitive match via Prisma's `mode: "insensitive"`.
        client: { email: { equals: user.email, mode: "insensitive" } },
      },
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
