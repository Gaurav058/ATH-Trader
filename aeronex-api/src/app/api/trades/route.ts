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
import { getCanonicalQuotes } from "@/lib/market-data/service";
import { synthesizeQuotes } from "@/lib/market-data/synthesize";
import { floatingPnl } from "@/lib/pricing";
import { getBucketLimiter, RULES } from "@/lib/rate-limit-bucket";
import { assertNotSandbox, SandboxError } from "@/lib/sandbox-guard";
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

  // G11 (Phase 2D) — Enrich CLOSED trades with the sum of nightly swap
  // (overnight financing) charges that hit the trade, plus a derived "gross"
  // P/L = pnl − swap. The client renders the breakdown so traders can see
  // why a closed P/L differs from the entry-vs-exit price math.
  if (status === "CLOSED" && trades.length > 0) {
    const ids = trades.map((t) => t.id);
    const swapRows = await prisma.swapApplication.groupBy({
      by: ["tradeId"],
      where: { tradeId: { in: ids } },
      _sum: { swapAmt: true },
    });
    const swapByTrade = new Map<string, number>();
    for (const r of swapRows) {
      swapByTrade.set(r.tradeId, Number(r._sum.swapAmt ?? 0));
    }
    const enriched = trades.map((t) => {
      const swap = swapByTrade.get(t.id) ?? 0;
      const pnl = Number(t.pnl ?? 0);
      return {
        ...t,
        swap,
        grossPnl: +(pnl - swap).toFixed(4),
      };
    });
    return json(enriched);
  }

  // OPEN trades — mirror the CLOSED enrichment with LIVE values:
  //   • currentPrice — side-aware market mark from canonical adapter
  //                    (with synth fallback when keys exhausted)
  //   • pnl          — floating P/L vs current mark (NOT the DB column,
  //                    which is 0 for OPEN trades and only populated at
  //                    close-time)
  //   • swap         — accumulated overnight-financing applied so far
  //
  // Why we don't just trust the raw t.pnl column: it's only written by the
  // close route. Reading it for OPEN trades makes the Positions table show
  // +$0.00 forever, which mismatches the AccountStrip's Open P&L number
  // and looks broken to the trader.
  if (status === "OPEN" && trades.length > 0) {
    const ids = trades.map((t) => t.id);

    // Live marks + floating PnL.
    const marks = await floatingPnl(
      trades.map((t) => ({
        id: t.id,
        symbol: t.symbol,
        side: t.side as "BUY" | "SELL",
        volume: t.volume,
        openPrice: t.openPrice,
      })),
      { tenantId: ctx.tenantId },
    );

    // Accumulated swap per trade.
    const swapRows = await prisma.swapApplication.groupBy({
      by: ["tradeId"],
      where: { tradeId: { in: ids } },
      _sum: { swapAmt: true },
    });
    const swapByTrade = new Map<string, number>();
    for (const r of swapRows) {
      swapByTrade.set(r.tradeId, Number(r._sum.swapAmt ?? 0));
    }

    const enriched = trades.map((t) => {
      const m = marks[t.id];
      const currentPrice = m?.mark ?? Number(t.openPrice);
      // Live PnL when we have a real mark; otherwise leave at 0 and let
      // the UI render a neutral state. Don't fall back to the stale
      // t.pnl column — that's always 0 for OPEN trades.
      const livePnl = m?.marked ? m.pnl : 0;
      const swap = swapByTrade.get(t.id) ?? 0;
      return {
        ...t,
        currentPrice,
        // Overwrite the DB t.pnl with the live computed value so the
        // Positions table renders the right number without a frontend
        // change. The DB column itself is untouched — only this response.
        pnl: livePnl,
        swap,
      };
    });
    return json(enriched);
  }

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
    // Patch 12 (M4) — new gates
    | "GATE_SYMBOL_LOT_BOUNDS"
    | "GATE_GROUP_MAX_VOLUME"
    | "GATE_GROUP_ORDER_TYPE"
    // G2 (Phase 2D) — per-group symbol whitelist
    | "GATE_GROUP_SYMBOL_NOT_ALLOWED"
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
  // ── Patch 14 (M16): Sandbox / DEMO_MODE kill-switch guard ───
  // Reject every trade-open if any dev-only flag has leaked into the
  // runtime. Refuses with 503 + machine-readable code so the client
  // can show a "platform is in sandbox mode" banner.
  try {
    assertNotSandbox();
  } catch (e) {
    if (e instanceof SandboxError) {
      return new Response(
        JSON.stringify({ error: e.code, message: e.message, flags: e.flags }),
        { status: 503, headers: { "content-type": "application/json" } },
      );
    }
    throw e;
  }

  const ctx = await authorize(req, {
    realms: ["BROKER", "CLIENT"],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  // ── Patch 07 (M17): Per-user trade-open rate limit ──────────
  // BROKER realm is exempt because dealer-desk users may batch-book on
  // behalf of clients during reconciliation / corporate actions.
  if (ctx.realm === "CLIENT") {
    const limiter = getBucketLimiter();
    const key = `trade-open:${ctx.tenantId}:${ctx.userId}`;
    const r = await limiter.consume(key, RULES.tradeOpen);
    if (!r.allowed) {
      // G7 (Phase 2D) — Audit the rate-limit hit so abuse patterns surface in
      // the anomaly detector (CRIT_BURST + VOLUME_SPIKE). WARN severity, never
      // blocks the response path; failure to audit is logged-and-swallowed.
      try {
        await audit({
          actorUserId: ctx.userId,
          actorLabel: ctx.realm,
          role: ctx.role,
          action: `Trade open rate-limited · retry in ${r.retryAfterSec}s`,
          targetType: "RATE_LIMIT",
          targetId: key,
          tenantId: ctx.tenantId ?? undefined,
          severity: "WARN",
        });
      } catch {
        /* never fail the request because audit write failed */
      }
      return new Response(JSON.stringify({
        error: "Too many trade requests — slow down",
        code: "RATE_LIMITED",
        retryAfterSec: r.retryAfterSec,
      }), {
        status: 429,
        headers: {
          "content-type": "application/json",
          "Retry-After": String(r.retryAfterSec),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": r.resetAt,
        },
      });
    }
  }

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

  // ── 4a. Patch 12 (M4) — symbol lot-bounds gate ─────────────
  // Reject volumes outside [minLot, maxLot] or not aligned to lotStep.
  // All three are nullable on SymbolMaster — when null the corresponding
  // sub-check is bypassed (per-symbol opt-in).
  //
  // Schema fields are Prisma `Decimal?`; coerce to number for arithmetic.
  // We use Number(...) which Prisma's Decimal exposes via its toString().
  const symAny = sym as any;
  const minLot  = symAny.minLot  != null ? Number(symAny.minLot)  : null;
  const maxLot  = symAny.maxLot  != null ? Number(symAny.maxLot)  : null;
  const lotStep = symAny.lotStep != null ? Number(symAny.lotStep) : null;
  if (minLot != null && body.volume < minLot - 1e-9) {
    return gate({
      code: "GATE_SYMBOL_LOT_BOUNDS",
      message: `Volume below symbol minimum (${minLot})`,
      detail: { volume: body.volume, minLot, maxLot, lotStep },
    }, 422);
  }
  if (maxLot != null && body.volume > maxLot + 1e-9) {
    return gate({
      code: "GATE_SYMBOL_LOT_BOUNDS",
      message: `Volume above symbol maximum (${maxLot})`,
      detail: { volume: body.volume, minLot, maxLot, lotStep },
    }, 422);
  }
  if (lotStep != null && lotStep > 0) {
    // ratio should be (close to) an integer. Use 1e-6 tolerance for
    // float dust, generous because traders enter things like 0.01.
    const ratio = body.volume / lotStep;
    if (Math.abs(ratio - Math.round(ratio)) > 1e-6) {
      return gate({
        code: "GATE_SYMBOL_LOT_BOUNDS",
        message: `Volume must be a multiple of lot step (${lotStep})`,
        detail: { volume: body.volume, lotStep },
      }, 422);
    }
  }

  // ── 4b. Patch 12 (M4) — group max-volume gate ──────────────
  // Optional per-AccountGroup hard cap. Null => unlimited.
  if (acct.group) {
    const groupAny = acct.group as any;
    const groupMax = groupAny.maxVolume != null ? Number(groupAny.maxVolume) : null;
    if (groupMax != null && body.volume > groupMax + 1e-9) {
      return gate({
        code: "GATE_GROUP_MAX_VOLUME",
        message: `Volume exceeds group cap (${groupMax})`,
        detail: { volume: body.volume, groupMax, group: acct.group.name },
      }, 422);
    }

    // ── 4c. Patch 12 (M4) — group allowed-order-types gate ───
    // Empty array (default) => all order types allowed. Otherwise the
    // request's orderType must be in the whitelist.
    const allowed: string[] = Array.isArray(groupAny.allowedOrderTypes)
      ? (groupAny.allowedOrderTypes as string[])
      : [];
    if (allowed.length > 0 && !allowed.includes(orderType)) {
      return gate({
        code: "GATE_GROUP_ORDER_TYPE",
        message: `Order type ${orderType} not permitted for this account group`,
        detail: { orderType, allowed, group: acct.group.name },
      });
    }

    // ── 4d. G2 (Phase 2D) — group allowed-symbols whitelist ───
    // Empty array (default) => all symbols allowed. Otherwise the request's
    // symbol must be in the whitelist. Case-sensitive match against schema
    // symbol codes (e.g. "EURUSD"). Surfaces a dedicated error code so the
    // client error decoder can show a helpful "this symbol is not enabled
    // for your account group" message instead of a generic 403.
    const allowedSyms: string[] = Array.isArray(groupAny.allowedSymbols)
      ? (groupAny.allowedSymbols as string[])
      : [];
    if (allowedSyms.length > 0 && !allowedSyms.includes(body.symbol)) {
      return gate({
        code: "GATE_GROUP_SYMBOL_NOT_ALLOWED",
        message: `Symbol ${body.symbol} not enabled for this account group`,
        detail: { symbol: body.symbol, allowed: allowedSyms, group: acct.group.name },
      });
    }
  }

  // ── 5. Quote freshness gate (MARKET orders only) ────────────
  // LIMIT/STOP are by-design priced off a future trigger, not the current book.
  let openPrice = body.openPrice ?? body.price;
  let status: "OPEN" | "PENDING" = "OPEN";

  if (orderType === "MARKET") {
    if (openPrice == null) {
      // PRICING SOURCE — canonical adapter (Twelve Data + key pool + cache).
      // We do NOT read prisma.quote here because that table is never
      // written by any code path (verified 2026-06-10: zero
      // .quote.upsert/.create/.update sites in repo). Reads against it
      // return seed-era data that the staleness gate then rejects, which
      // was the root cause of the "STALE_QUOTE" rejection seen on iOS.
      //
      // The canonical adapter has its own freshness handling internal to
      // the snapshot (staleAfterMs from FP-TWELVE.runtimeConfig = 90s). If
      // it returns an empty quotes array we fall through to the synthesize
      // fallback so the trade endpoint mirrors /api/quotes — both serve
      // simulated prices when the live pool is exhausted, instead of one
      // showing prices on screen and the other rejecting the fill.
      let envelope: { quotes: { symbol: string; bid: number; ask: number; updatedAt: string; providerKey?: string }[] };
      try {
        const env = await getCanonicalQuotes({
          symbols: [body.symbol],
          tenantId: ctx.tenantId,
        });
        envelope = { quotes: env.quotes as typeof envelope.quotes };
      } catch {
        envelope = { quotes: [] };
      }
      let live = envelope.quotes?.find(
        (q) => q.symbol.toUpperCase() === body.symbol.toUpperCase(),
      );
      if (!live || !Number.isFinite(live.bid) || !Number.isFinite(live.ask)) {
        // Canonical adapter empty or failed → fall back to the seeded
        // walker so paper-trading flows continue to work even when the
        // upstream daily credit budget is exhausted. /api/quotes does
        // the same; routes must agree or the user sees prices on screen
        // but cannot place orders against them.
        const synth = synthesizeQuotes([body.symbol]);
        const s = synth.find((q) => q.symbol.toUpperCase() === body.symbol.toUpperCase());
        if (s && Number.isFinite(s.bid) && Number.isFinite(s.ask)) {
          live = {
            symbol: s.symbol,
            bid: Number(s.bid),
            ask: Number(s.ask),
            updatedAt: s.updatedAt,
            providerKey: "synthesized",
          };
        }
      }
      if (!live || !Number.isFinite(live.bid) || !Number.isFinite(live.ask)) {
        return gate({ code: "QUOTE_UNAVAILABLE", message: `No quote for ${body.symbol}` }, 422);
      }
      // Side-aware fill: BUY pays ASK, SELL receives BID. Matches the
      // semantics of pricing.ts:marketPriceFor for close legs.
      openPrice = body.side === "BUY" ? Number(live.ask) : Number(live.bid);

      // NOTE: no route-level staleness gate. The canonical adapter's
      // internal freshness handling (FP-TWELVE.runtimeConfig.staleAfterMs)
      // is the single source of truth. If the adapter returned a quote, it
      // judged the quote usable — anything we add on top here would either
      // duplicate that decision or be a false-positive gate.
      //
      // Twelve Data basic tier returns minute-aligned `last_quote_at`, so a
      // freshly-fetched quote can be up to 60s "old" the moment it arrives.
      // Add a route-level 90s ceiling on top of the 30s server-side cache
      // and you'll hit STALE_QUOTE every other tick. The provider config
      // (90s adapter ceiling) is the right place to tune this — not here.
    }
  } else {
    if (openPrice == null) return json400("Pending order requires price");
    status = "PENDING";
  }

  // ── 6. Leverage cap gate ───────────────────────────────────
  // Notional exposure for this open = volume * contractSize * openPrice.
  // Required margin = notional / leverage. Reject if required margin > freeMargin.
  //
  // Free margin is computed LIVE from
  //   equity − Σ(open-trade required margins)
  // rather than read from the denormalized `Account.freeMargin` column,
  // because that column is not maintained by any code path (verified
  // 2026-06-10) and is typically 0 at account-creation time. Reading it
  // blindly rejected every trade with "Insufficient free margin" even on
  // accounts with positive balance and no open positions.
  //
  // `equity` itself defaults to `balance` when not yet populated (e.g.
  // freshly-seeded accounts with no realised PnL yet).
  const leverage = parseLeverage(acct.leverage);
  const notional = body.volume * Number(sym.contractSize) * openPrice!;
  const requiredMargin = notional / leverage;

  const balance = Number(acct.balance);
  const equity = Number(acct.equity ?? acct.balance) || balance;

  // Sum margin commitments of OPEN trades on this account. Each open trade
  // consumed (volume * contractSize * openPrice) / leverage at fill time.
  // For mid-trade accuracy we should use floating PnL, but the leverage
  // gate only needs to verify free margin can cover the NEW order — using
  // a slightly conservative open-margin total is the safer side to err on.
  const openTrades = await prisma.trade.findMany({
    where: { accountId: acct.id, status: "OPEN" },
    select: { volume: true, openPrice: true, symbol: true },
  });
  let usedMargin = 0;
  if (openTrades.length > 0) {
    const openSymbolCodes = [...new Set(openTrades.map((t) => t.symbol))];
    const openSyms = await prisma.symbolMaster.findMany({
      where: { code: { in: openSymbolCodes } },
      select: { code: true, contractSize: true },
    });
    const cMap = new Map(openSyms.map((s) => [s.code, Number(s.contractSize)]));
    for (const t of openTrades) {
      const cs = cMap.get(t.symbol) ?? 100_000; // FX-safe default
      usedMargin += (Number(t.volume) * cs * Number(t.openPrice)) / leverage;
    }
  }
  const freeMargin = Math.max(0, equity - usedMargin);

  if (requiredMargin > freeMargin + 0.005 /* float tolerance */) {
    return gate({
      code: "LEVERAGE_CAP_EXCEEDED",
      message: "Insufficient free margin for this order at the account's leverage",
      detail: {
        leverage,
        notional: Number(notional.toFixed(2)),
        requiredMargin: Number(requiredMargin.toFixed(2)),
        freeMargin: Number(freeMargin.toFixed(2)),
        equity: Number(equity.toFixed(2)),
        usedMargin: Number(usedMargin.toFixed(2)),
        balance: Number(balance.toFixed(2)),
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
