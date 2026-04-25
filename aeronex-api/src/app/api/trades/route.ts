import { authorize, json, json400, BROKER_READ, INFRAOS_READ, CLIENT_TRADER, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { marketPriceFor } from "@/lib/pricing";
import { z } from "zod";

export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER", "CLIENT"],
    roles: [...INFRAOS_READ, ...BROKER_READ, ...CLIENT_TRADER],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const accountId = url.searchParams.get("accountId") ?? undefined;

  const where = {
    tenantId: ctx.tenantId!,
    ...(status ? { status: status as never } : {}),
    ...(accountId ? { accountId } : {}),
    ...(ctx.realm === "CLIENT"
      ? { account: { client: { email: ctx.email } } }
      : {}),
  };

  const trades = await prisma.trade.findMany({
    where,
    orderBy: { openedAt: "desc" },
    take: 200,
    include: { account: { select: { id: true, currency: true } } },
  });
  return json(trades);
}

const NewTrade = z.object({
  accountId: z.string(),
  symbol: z.string(),
  side: z.enum(["BUY", "SELL"]),
  type: z.enum(["MARKET", "LIMIT", "STOP"]).optional(),
  volume: z.number().positive(),
  price: z.number().positive().optional(),
  openPrice: z.number().positive().optional(), // if omitted, snapped from Quote book
  sl: z.number().optional(),
  tp: z.number().optional(),
});

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;
  const parsed = NewTrade.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");

  const acct = await prisma.account.findUnique({ where: { id: parsed.data.accountId } });
  if (!acct || acct.tenantId !== ctx.tenantId) return json400("Account not in tenant scope");
  if (acct.status !== "ACTIVE") return json400("Account not active");

  if (ctx.realm === "CLIENT") {
    const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true } });
    if (!user?.email) return json400("Unable to resolve client identity");
    const ownerClient = await prisma.client.findUnique({
      where: { id: acct.clientId },
      select: { email: true },
    });
    if (!ownerClient || ownerClient.email.toLowerCase() !== user.email.toLowerCase()) {
      return json400("Account does not belong to the authenticated client");
    }
  }

  // Canonical order semantics:
  // - MARKET: opens immediately (status OPEN), price from body or live book
  // - LIMIT/STOP: stored as pending intent (status PENDING) at requested trigger price
  const orderType = parsed.data.type ?? "MARKET";
  let openPrice = parsed.data.openPrice ?? parsed.data.price;
  let status: "OPEN" | "PENDING" = "OPEN";

  if (orderType === "MARKET") {
    if (openPrice == null) {
      const mark = await marketPriceFor(parsed.data.symbol, parsed.data.side === "BUY" ? "open-buy" : "open-sell");
      if (mark == null) return json400(`No quote for ${parsed.data.symbol}; pass openPrice explicitly`);
      openPrice = mark;
    }
  } else {
    if (openPrice == null) return json400("Pending order requires price");
    status = "PENDING";
  }

  const id = `T-${new Date().toISOString().slice(0,10).replace(/-/g,"")}-${Math.floor(Math.random()*1e6).toString().padStart(6,"0")}`;
  const trade = await prisma.trade.create({
    data: {
      id,
      tenantId: ctx.tenantId!,
      accountId: acct.id,
      symbol: parsed.data.symbol,
      side: parsed.data.side,
      volume: parsed.data.volume,
      openPrice,
      sl: parsed.data.sl,
      tp: parsed.data.tp,
      status,
    },
  });
  await audit({
    actorUserId: ctx.userId, actorLabel: ctx.realm,
    role: ctx.role,
    action: status === "OPEN"
      ? `Trade opened: ${trade.symbol} ${trade.side} ${String(trade.volume)}`
      : `Order queued: ${orderType} ${trade.symbol} ${trade.side} ${String(trade.volume)} @ ${String(openPrice)}`,
    targetType: "TRADE", targetId: trade.id, tenantId: ctx.tenantId!,
  });
  return json({ ...trade, type: orderType }, { status: 201 });
}
