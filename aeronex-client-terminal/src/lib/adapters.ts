/**
 * Adapters: API DTO → Client Terminal frontend shapes.
 */
import type { Position, Account } from "@/types";
import type { Account as ApiAccount, Trade as ApiTrade } from "./api-types";

export function toAccount(a: ApiAccount): Account {
  const typeMap: Record<string, Account["type"]> = {
    LIVE: "LIVE-STD", DEMO: "DEMO-STD",
  };
  return {
    id: a.id,
    type: typeMap[a.type] ?? "LIVE-STD",
    currency: (a.currency as Account["currency"]) ?? "USD",
    balance: Number(a.balance), equity: Number(a.equity), freeMargin: Number(a.freeMargin),
    marginLevel: Number(a.marginLevel ?? 0), leverage: a.leverage,
    status: a.status === "ACTIVE" ? "ACTIVE" : a.status === "LOCKED" ? "READ_ONLY" : "FROZEN",
    server: a.server,
  };
}

export function toPosition(t: ApiTrade): Position {
  const volume = Number(t.volume);
  const openPrice = Number(t.openPrice);
  const closePrice = t.closePrice != null ? Number(t.closePrice) : null;
  const profit = t.profit != null ? Number(t.profit) : 0;
  return {
    id: t.id, symbol: t.symbol, side: t.side, volume,
    openPrice,
    currentPrice: closePrice ?? openPrice,
    sl: null, tp: null,
    pnl: profit,
    margin: volume * openPrice * 0.01,
    openTime: t.openedAt.replace("T", " ").slice(0, 16),
  };
}

export function toClosedTrade(t: ApiTrade) {
  const volume = Number(t.volume);
  const openPrice = Number(t.openPrice);
  const closePrice = t.closePrice != null ? Number(t.closePrice) : openPrice;
  const profit = t.profit != null ? Number(t.profit) : 0;
  return {
    id: t.id, symbol: t.symbol, side: t.side, volume,
    openPrice, closePrice, pnl: profit,
    openTime: t.openedAt.replace("T", " ").slice(0, 16),
    closeTime: t.closedAt ? t.closedAt.replace("T", " ").slice(0, 16) : "—",
    duration: "—",
  };
}