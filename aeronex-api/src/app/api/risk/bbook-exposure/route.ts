import { authorize, json, json404, BROKER_READ, INFRAOS_READ, isCtx } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { getSystemConfigBool } from "@/lib/system-config";
import { computeBbookExposure, BBOOK_LP_ID } from "@/lib/risk/bbook";

/**
 * GET /api/risk/bbook-exposure
 *
 * Aggregates per-symbol exposure for trades routed to the broker's internal
 * B-book. A trade is considered B-book when either:
 *   • `trade.lp === "INTERNAL_BBOOK"`, or
 *   • the tenant's `executionMode` is `"B-book"` (tenant-wide B-book) AND
 *     the trade has no explicit external LP tag.
 *
 * The response is honest about whether B-book is enabled for the requesting
 * tenant — the page renders a disabled-state when it isn't.
 */
export async function GET(req: Request) {
  const ctx = await authorize(req, {
    realms: ["INFRAOS", "BROKER"],
    roles: [...INFRAOS_READ, ...BROKER_READ],
    requireTenant: true,
  });
  if (!isCtx(ctx)) return ctx;

  const tenant = await prisma.tenant.findUnique({
    where: { id: ctx.tenantId! },
    select: { id: true, name: true, executionMode: true },
  });
  if (!tenant) return json404("Tenant not found");

  const switchOn = await getSystemConfigBool("bbook_execution_enabled", false);
  const lpBoundBbook = await prisma.tenantLPBinding.findFirst({
    where: { tenantId: tenant.id, lpId: BBOOK_LP_ID },
    select: { id: true, executionMode: true },
  });
  const tenantBbook = tenant.executionMode === "B-book";
  const enabled = switchOn && (tenantBbook || !!lpBoundBbook);

  if (!enabled) {
    return json({
      enabled: false,
      switchOn,
      tenantExecutionMode: tenant.executionMode,
      bboundLp: !!lpBoundBbook,
      summary: { rows: [], totalNotional: 0, totalTrades: 0, topConcentrationPct: 0 },
    });
  }

  const trades = await prisma.trade.findMany({
    where: { tenantId: tenant.id, status: "OPEN" },
    select: { symbol: true, side: true, volume: true, openPrice: true, status: true, lp: true },
  });
  const summary = computeBbookExposure(
    trades.map(t => ({
      symbol: t.symbol,
      side: t.side,
      volume: t.volume.toString(),
      openPrice: t.openPrice.toString(),
      status: t.status,
      lp: t.lp,
    })),
    tenant.executionMode,
  );

  return json({
    enabled: true,
    switchOn,
    tenantExecutionMode: tenant.executionMode,
    bboundLp: !!lpBoundBbook,
    summary,
  });
}
