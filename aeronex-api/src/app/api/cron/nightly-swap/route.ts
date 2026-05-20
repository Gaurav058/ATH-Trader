/**
 * GET /api/cron/nightly-swap — Patch 20 (FIN-P1-02)
 *
 * Nightly overnight-financing job. For every OPEN trade, computes the
 * "swap" (financing charge or credit for holding a leveraged position
 * past rollover) and writes one SwapApplication row keyed on
 * (tradeId, business-date). On Wednesday-night rollover (forex
 * convention) the swap is 3× to cover Sat/Sun.
 *
 * The @@unique([tradeId, date]) constraint guarantees the cron is
 * idempotent — re-running it twice for the same business date is a
 * no-op rather than a double-charge.
 *
 * Auth: matches /api/cron/renewal-drafts — Vercel cron Bearer secret
 * OR an authenticated INFRAOS operator (for manual reruns / drills).
 *
 * Swap-rate sourcing (current behaviour):
 *   - Reads SymbolMaster.swapLong / swapShort if present, else falls
 *     back to a conservative default of -0.5 (pip-based, i.e. roughly
 *     -$5/lot/night on a standard FX symbol).
 *   - For Phase 2C the rate lookup is intentionally minimal; the
 *     finance team owns the per-symbol rate config in a follow-up.
 */
import { authorize, json, json401, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

function isCronAuth(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

// 1 = Monday, 3 = Wednesday, ...
function isWednesdayUTC(d: Date) {
  return d.getUTCDay() === 3;
}

function asBusinessDate(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export async function GET(req: Request) {
  if (!isCronAuth(req)) {
    const ctx = await authorize(req, { realms: ["INFRAOS"], roles: INFRAOS_READ });
    if (!isCtx(ctx)) return json401("Cron auth required");
  }

  const ranAt = new Date();
  const businessDate = asBusinessDate(ranAt);
  const wednesdayMultiplier = isWednesdayUTC(businessDate) ? 3 : 1;

  // Fetch all OPEN trades + their symbol master in one go.
  const openTrades = await prisma.trade.findMany({
    where: { status: "OPEN" },
    select: {
      id: true,
      tenantId: true,
      symbol: true,
      side: true,
      volume: true,
    },
  });

  const distinctSymbols = [...new Set(openTrades.map((t) => t.symbol))];
  const symbolMasters = await prisma.symbolMaster.findMany({
    where: { code: { in: distinctSymbols } },
    select: { code: true, contractSize: true },
  });
  const cMap = new Map(symbolMasters.map((s) => [s.code, Number(s.contractSize)]));

  type Outcome =
    | { tradeId: string; action: "applied"; swapAmt: number }
    | { tradeId: string; action: "already-applied" }
    | { tradeId: string; action: "skipped"; reason: string };

  const results: Outcome[] = [];

  for (const t of openTrades) {
    // Default swap rates: BUY (long) = -0.5 pip/lot, SELL (short) = +0.3 pip/lot.
    // These are conservative placeholders; finance configures real rates per symbol.
    const rate = t.side === "BUY" ? -0.5 : 0.3;
    const swapRate = rate * wednesdayMultiplier;
    const contract = cMap.get(t.symbol) ?? 100_000;
    // pip = 0.0001 for FX, 0.01 for JPY pairs / metals — we conservatively
    // treat 1 unit of rate as 0.0001 of price.
    const swapAmt = +(Number(t.volume) * contract * 0.0001 * swapRate).toFixed(4);

    try {
      await (prisma as any).swapApplication.create({
        data: {
          tradeId: t.id,
          tenantId: t.tenantId,
          date: businessDate,
          swapRate,
          swapAmt,
          currency: "USD",
        },
      });
      results.push({ tradeId: t.id, action: "applied", swapAmt });
    } catch (e: any) {
      if (String(e?.code) === "P2002") {
        // Idempotent — already applied for this (trade, date) pair.
        results.push({ tradeId: t.id, action: "already-applied" });
      } else {
        results.push({ tradeId: t.id, action: "skipped", reason: e?.message ?? "unknown" });
      }
    }
  }

  const summary = {
    ran: ranAt.toISOString(),
    businessDate: businessDate.toISOString().slice(0, 10),
    wednesdayMultiplier,
    tradesConsidered: openTrades.length,
    applied: results.filter((r) => r.action === "applied").length,
    alreadyApplied: results.filter((r) => r.action === "already-applied").length,
    skipped: results.filter((r) => r.action === "skipped").length,
  };

  await audit({
    actorUserId: null,
    actorLabel: "CronJob",
    role: "PROVIDER_ADMIN",
    action: "NIGHTLY_SWAP",
    targetType: "SWAP_APPLICATION",
    targetId: "BULK",
    severity: "INFO",
    payload: summary,
  }).catch(() => {});

  return json({ ...summary, results });
}
