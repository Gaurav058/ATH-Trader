// Patch 04 — TRAD-P0-01 + FEED-P0-01 + BRKR-P0-01 + BRKR-P0-02 + BRKR-P0-03 + CLI-P0-01
// Replaces: aeronex-api/src/app/api/trades/route.ts
//
// Adds a precondition block to POST /api/trades that enforces ALL of:
//   1. KYC tier ≥ BASIC (CLIENT realm only; BROKER realm can still book on behalf)
//   2. User has accepted the current Tenant.traderAgreementVersion (CLIENT only)
//   3. SymbolMaster.status === 'ACTIVE' (both realms)
//   4. Account.leverage cap honoured (notional / leverage <= freeMargin)
//   5. AccountGroup.policy permits trading (TRADE_ENABLED only)
//   6. Quote freshness: Quote.updatedAt within DEFAULT_STALE_AFTER_MS for MARKET orders
//
// All checks return a typed error code so the client can render the right
// modal. The GET handler is unchanged from the current implementation.
import {
  authorize, json, json400, json403,
  BROKER_READ, INFRAOS_READ, CLIENT_TRADER, isCtx,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { marketPriceFor } from "@/lib/pricing";
import { DEFAULT_STALE_AFTER_MS } from "@/lib/market-data/types";
import { z } from "zod";

// ─────────────────────────────────────────────────────────────
// GET — unchanged
// ─────────────────────────────────────────────────────────────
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

// ─────────────────────────────────────────────────────────────
// POST — with precondition block
// ─────────────────────────────────────────────────────────────
const NewTrade = z.object({
  accountId: z.string(),
  symbol: z.string(),
  side: z.enum(["BUY", "SELL"]),
  type: z.enum(["MARKET", "LIMIT", "STOP"]).optional(),
  volume: z.number().positive(),
  price: z.number().positive().optional(),
  openPrice: z.number().positive().optional(),
  sl: z.number().optional(),
  tp: z.number().optional(),
});

type GateError = {
  code:
    | "GATE_KYC_REQUIRED"
    | "GATE_AGREEMENT_REQUIRED"
    | "GATE_SYMBOL_DISABLED"
    | "GATE_SYMBOL_UNKNOWN"
    | "GATE_GROUP_POLICY"
    | "LEVERAGE_CAP_EXCEEDED"
    | "STALE_QUOTE"
    | "QUOTE_UNAVAILABLE";
  message: string;
  detail?: unknown;
};
const gate = (e: GateError, status = 403) =>
  json({ error: e.message, code: e.code, detail: e.detail }, { status });

// "1:100" → 100. Returns 1 if format is unexpected (safe minimum).
function parseLeverage(s: string | null | undefined): number {
  if (!s) return 1;
  const m = /^1\s*:\s*(\d+)$/.exec(s);
  return m ? Math.max(1, Number(m[1])) : 1;
}

export async function POST(req: Request) {
  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const parsed = NewTrade.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json400(parsed.error.issues[0]?.message ?? "Invalid body");
  const body = parsed.data;
  const orderType = body.type ?? "MARKET";

  // ── Account + ownership ────────────────────────────────────
  const acct = await prisma.account.findUnique({
    where: { id: body.accountId },
    include: { client: true, group: true },
  });
  if (!acct || acct.tenantId !== ctx.tenantId) return json400("Account not in tenant scope");
  if (acct.status !== "ACTIVE") return json400("Account not active");

  if (ctx.realm === "CLIENT") {
    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { email: true, acceptedTraderAgreementVersion: true },
    });
    if (!user?.email) return json400("Unable to resolve client identity");
    if (acct.client.email.toLowerCase() !== user.email.toLowerCase()) {
      return json400("Account does not belong to the authenticated client");
    }

    // ── 1. KYC gate ──────────────────────────────────────────
    const kycOk = ["BASIC", "FULL"].includes(acct.client.kycTier);
    if (!kycOk) {
      return gate({
        code: "GATE_KYC_REQUIRED",
        message: "Trading requires an approved KYC tier",
        detail: { currentTier: acct.client.kycTier },
      });
    }

    // ── 2. Trader-agreement gate ─────────────────────────────
    const tenant = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId! },
      select: { traderAgreementVersion: true },
    });
    const required = tenant?.traderAgreementVersion ?? null;
    if (required != null && user.acceptedTraderAgreementVersion !== required) {
      return gate({
        code: "GATE_AGREEMENT_REQUIRED",
        message: "You must accept the current trader agreement before trading",
        detail: { requiredVersion: required, acceptedVersion: user.acceptedTraderAgreementVersion ?? null },
      });
    }
  }

  // ── 3. Symbol gate ─────────────────────────────────────────
  const sym = await prisma.symbolMaster.findUnique({ where: { code: body.symbol } });
  if (!sym) {
    return gate({ code: "GATE_SYMBOL_UNKNOWN", message: `Symbol ${body.symbol} is not in the catalog` }, 400);
  }
  if (sym.status !== "ACTIVE") {
    return gate({
      code: "GATE_SYMBOL_DISABLED",
      message: `Symbol ${body.symbol} is not tradable`,
      detail: { status: sym.status, health: sym.health },
    });
  }

  // ── 4. Group policy gate ───────────────────────────────────
  if (acct.group && acct.group.policy !== "TRADE_ENABLED") {
    return gate({
      code: "GATE_GROUP_POLICY",
      message: `Account group policy disallows trading (${acct.group.policy})`,
      detail: { policy: acct.group.policy, group: acct.group.name },
    });
  }

  // ── 5. Quote freshness gate (MARKET orders only) ────────────
  // LIMIT/STOP are by-design priced off a future trigger, not the current book.
  let openPrice = body.openPrice ?? body.price;
  let status: "OPEN" | "PENDING" = "OPEN";

  if (orderType === "MARKET") {
    if (openPrice == null) {
      const action = body.side === "BUY" ? "open-buy" : "open-sell";
      const mark = await marketPriceFor(body.symbol, action);
      if (mark == null) {
        return gate({ code: "QUOTE_UNAVAILABLE", message: `No quote for ${body.symbol}` }, 422);
      }
      openPrice = mark;
    }
    // Verify the underlying quote isn't stale. We re-read the Quote row
    // explicitly (marketPriceFor only returns the number).
    const quote = await prisma.quote.findUnique({ where: { symbol: body.symbol } });
    if (quote) {
      const ageMs = Date.now() - new Date(quote.updatedAt).getTime();
      if (ageMs > DEFAULT_STALE_AFTER_MS) {
        return gate({
          code: "STALE_QUOTE",
          message: "Quote is stale; refresh and retry",
          detail: { ageMs, staleAfterMs: DEFAULT_STALE_AFTER_MS, observedAt: quote.updatedAt },
        }, 422);
      }
    }
  } else {
    if (openPrice == null) return json400("Pending order requires price");
    status = "PENDING";
  }

  // ── 6. Leverage cap gate ───────────────────────────────────
  // Notional exposure for this open = volume * contractSize * openPrice.
  // Required margin = notional / leverage. Reject if required margin > freeMargin.
  // We pull contractSize live from SymbolMaster since pricing.ts caches it.
  const leverage = parseLeverage(acct.leverage);
  const notional = body.volume * sym.contractSize * openPrice!;
  const requiredMargin = notional / leverage;
  const freeMargin = Number(acct.freeMargin);
  if (requiredMargin > freeMargin + 0.005 /* float tolerance */) {
    return gate({
      code: "LEVERAGE_CAP_EXCEEDED",
      message: "Insufficient free margin for this order at the account's leverage",
      detail: {
        leverage,
        notional: Number(notional.toFixed(2)),
        requiredMargin: Number(requiredMargin.toFixed(2)),
        freeMargin: Number(freeMargin.toFixed(2)),
      },
    }, 422);
  }

  // ── Persist ────────────────────────────────────────────────
  const id = `T-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${
    Math.floor(Math.random() * 1e6).toString().padStart(6, "0")
  }`;
  const trade = await prisma.trade.create({
    data: {
      id,
      tenantId: ctx.tenantId!,
      accountId: acct.id,
      symbol: body.symbol,
      side: body.side,
      volume: body.volume,
      openPrice: openPrice!,
      sl: body.sl,
      tp: body.tp,
      status,
    },
  });

  await audit({
    actorUserId: ctx.userId,
    actorLabel: ctx.realm,
    role: ctx.role,
    action: status === "OPEN"
      ? `Trade opened: ${trade.symbol} ${trade.side} ${String(trade.volume)} @ ${String(openPrice)} (lev ${leverage}x, gates: kyc+agreement+symbol+group+freshness OK)`
      : `Order queued: ${orderType} ${trade.symbol} ${trade.side} ${String(trade.volume)} @ ${String(openPrice)}`,
    targetType: "TRADE",
    targetId: trade.id,
    tenantId: ctx.tenantId!,
  });

  return json({ ...trade, type: orderType }, { status: 201 });
}
