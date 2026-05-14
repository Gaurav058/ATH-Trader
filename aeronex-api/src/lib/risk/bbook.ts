/**
 * Pure helpers for B-book exposure aggregation. Kept side-effect free so
 * vitest can exercise them without a database or HTTP layer.
 */

export const BBOOK_LP_ID = "INTERNAL_BBOOK";

/** Conservative per-symbol contract sizes used to compute USD notional. */
const CONTRACT_SIZE: Record<string, number> = {
  EURUSD: 100000, GBPUSD: 100000, USDJPY: 100000, USDCHF: 100000,
  AUDUSD: 100000, USDCAD: 100000, NZDUSD: 100000,
  XAUUSD: 100, XAGUSD: 5000,
  BTCUSD: 1, ETHUSD: 1,
};

const DEFAULT_CONTRACT_SIZE = 100000;

export type BbookTradeInput = {
  symbol: string;
  side: "BUY" | "SELL";
  volume: number | string;
  openPrice: number | string;
  status: string;
  lp?: string | null;
};

export type BbookExposureRow = {
  symbol: string;
  buyVol: number;
  sellVol: number;
  net: number;
  notional: number;
  trades: number;
};

export type BbookExposureSummary = {
  rows: BbookExposureRow[];
  totalNotional: number;
  totalTrades: number;
  topConcentrationPct: number;
};

/**
 * Returns true when a trade should count toward the B-book exposure surface.
 * Rules:
 *   1. Trade must be OPEN (closed trades are not active risk).
 *   2. EITHER the trade is explicitly bound to the INTERNAL_BBOOK LP,
 *      OR the tenant's executionMode is "B-book" (and the trade is not
 *      explicitly routed to an external A-book LP).
 */
export function isBbookTrade(trade: BbookTradeInput, tenantExecutionMode: string): boolean {
  if (trade.status !== "OPEN") return false;
  if (trade.lp === BBOOK_LP_ID) return true;
  if (tenantExecutionMode === "B-book") {
    // tenant-wide B-book: only exclude trades with an explicit external LP tag
    return !trade.lp;
  }
  return false;
}

export function computeBbookExposure(
  trades: BbookTradeInput[],
  tenantExecutionMode: string,
): BbookExposureSummary {
  const map = new Map<string, BbookExposureRow>();
  for (const t of trades) {
    if (!isBbookTrade(t, tenantExecutionMode)) continue;
    const row = map.get(t.symbol) ?? {
      symbol: t.symbol, buyVol: 0, sellVol: 0, net: 0, notional: 0, trades: 0,
    };
    const v = Number(t.volume) || 0;
    if (t.side === "BUY") row.buyVol += v; else row.sellVol += v;
    row.net = row.buyVol - row.sellVol;
    const cs = CONTRACT_SIZE[t.symbol] ?? DEFAULT_CONTRACT_SIZE;
    row.notional += v * cs * (Number(t.openPrice) || 0);
    row.trades += 1;
    map.set(t.symbol, row);
  }
  const rows = Array.from(map.values()).sort(
    (a, b) => Math.abs(b.notional) - Math.abs(a.notional),
  );
  const totalNotional = rows.reduce((s, r) => s + Math.abs(r.notional), 0);
  const totalTrades = rows.reduce((s, r) => s + r.trades, 0);
  const topConcentrationPct =
    totalNotional && rows[0] ? (Math.abs(rows[0].notional) / totalNotional) * 100 : 0;
  return { rows, totalNotional, totalTrades, topConcentrationPct };
}
