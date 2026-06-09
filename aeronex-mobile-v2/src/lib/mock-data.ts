/**
 * Mock data for Phase 0 UI preview.
 *
 * Replace with real `/api/me`, `/api/quotes`, `/api/positions` etc. once
 * Phase 1 backend ships (MOBILE-AUTH-PHASE-1-SPEC.md).
 */
import type {
  Account,
  Symbol,
  Quote,
  Position,
  Transaction,
  KycStatus,
} from "./api-types";

export const MOCK_ACCOUNT: Account = {
  id: "ACC-W7WGYB",
  code: "ACC-W7WGYB",
  status: "ACTIVE",
  type: "LIVE",
  tenantId: "BRK-1001",
  clientId: "CL-0002",
  baseCurrency: "USD",
  leverage: 100,
  balance: 10_000,
  equity: 10_237.84,
  openPnL: 237.84,
  marginUsed: 1240.5,
  marginLevel: 825,
  positionMode: "HEDGING",
};

export const MOCK_KYC_STATUS: KycStatus = "BASIC";

export const MOCK_WATCHLIST: Array<{
  symbol: Symbol;
  quote: Quote;
  changePct: number;
}> = [
  {
    symbol: makeSymbol("EURUSD", "EUR vs USD", "FX", 5, 0.00001),
    quote: makeQuote("EURUSD", 1.08742, 1.08745, 1.08755, +0.18),
    changePct: +0.18,
  },
  {
    symbol: makeSymbol("GBPUSD", "GBP vs USD", "FX", 5, 0.00001),
    quote: makeQuote("GBPUSD", 1.27451, 1.27455, 1.27430, -0.09),
    changePct: -0.09,
  },
  {
    symbol: makeSymbol("USDJPY", "USD vs JPY", "FX", 3, 0.001),
    quote: makeQuote("USDJPY", 157.281, 157.286, 157.245, +0.32),
    changePct: +0.32,
  },
  {
    symbol: makeSymbol("XAUUSD", "Gold spot vs USD", "METAL", 2, 0.01),
    quote: makeQuote("XAUUSD", 2384.21, 2384.5, 2381.05, +0.45),
    changePct: +0.45,
  },
  {
    symbol: makeSymbol("XAGUSD", "Silver spot vs USD", "METAL", 3, 0.001),
    quote: makeQuote("XAGUSD", 29.512, 29.524, 29.598, -0.74),
    changePct: -0.74,
  },
  {
    symbol: makeSymbol("BTCUSD", "Bitcoin", "CRYPTO", 2, 0.01),
    quote: makeQuote("BTCUSD", 67_240.5, 67_265.0, 66_812.0, +1.84),
    changePct: +1.84,
  },
  {
    symbol: makeSymbol("ETHUSD", "Ethereum", "CRYPTO", 2, 0.01),
    quote: makeQuote("ETHUSD", 3525.4, 3526.8, 3478.1, +2.45),
    changePct: +2.45,
  },
  {
    symbol: makeSymbol("US30", "Dow Jones", "INDEX", 1, 0.1),
    quote: makeQuote("US30", 39_142.5, 39_145.0, 39_088.0, +0.31),
    changePct: +0.31,
  },
  {
    symbol: makeSymbol("NAS100", "Nasdaq 100", "INDEX", 1, 0.1),
    quote: makeQuote("NAS100", 18_124.8, 18_127.0, 18_028.0, +0.84),
    changePct: +0.84,
  },
  {
    symbol: makeSymbol("USOIL", "WTI Crude", "ENERGY", 2, 0.01),
    quote: makeQuote("USOIL", 80.45, 80.49, 80.95, -0.62),
    changePct: -0.62,
  },
];

export const MOCK_POSITIONS: Position[] = [
  {
    id: "POS-1",
    accountId: "ACC-W7WGYB",
    symbol: "EURUSD",
    side: "BUY",
    volume: 0.1,
    openPrice: 1.0862,
    currentPrice: 1.08743,
    sl: 1.082,
    tp: 1.092,
    pnl: 12.3,
    swap: -0.18,
    commission: -0.6,
    openedAt: "2026-06-08T08:14:00.000Z",
  },
  {
    id: "POS-2",
    accountId: "ACC-W7WGYB",
    symbol: "XAUUSD",
    side: "BUY",
    volume: 0.05,
    openPrice: 2370.4,
    currentPrice: 2384.21,
    sl: 2350,
    tp: 2410,
    pnl: 69.05,
    swap: -0.42,
    commission: -1.2,
    openedAt: "2026-06-07T15:42:00.000Z",
  },
  {
    id: "POS-3",
    accountId: "ACC-W7WGYB",
    symbol: "GBPUSD",
    side: "SELL",
    volume: 0.05,
    openPrice: 1.2768,
    currentPrice: 1.27451,
    sl: 1.282,
    tp: 1.269,
    pnl: 11.45,
    swap: -0.31,
    commission: -0.55,
    openedAt: "2026-06-08T09:01:00.000Z",
  },
];

export const MOCK_HISTORY: Position[] = [
  {
    id: "POS-H1",
    accountId: "ACC-W7WGYB",
    symbol: "BTCUSD",
    side: "BUY",
    volume: 0.01,
    openPrice: 65_200,
    currentPrice: 66_510,
    pnl: 131.0,
    swap: 0,
    commission: -2.4,
    openedAt: "2026-06-05T11:14:00.000Z",
  },
  {
    id: "POS-H2",
    accountId: "ACC-W7WGYB",
    symbol: "USOIL",
    side: "SELL",
    volume: 0.1,
    openPrice: 82.4,
    currentPrice: 80.95,
    pnl: 14.5,
    swap: -0.6,
    commission: -1.2,
    openedAt: "2026-06-04T07:42:00.000Z",
  },
  {
    id: "POS-H3",
    accountId: "ACC-W7WGYB",
    symbol: "EURUSD",
    side: "SELL",
    volume: 0.2,
    openPrice: 1.0894,
    currentPrice: 1.0901,
    pnl: -14.0,
    swap: -0.18,
    commission: -1.4,
    openedAt: "2026-06-02T12:14:00.000Z",
  },
];

export const MOCK_TRANSACTIONS: Transaction[] = [
  {
    id: "TX-1",
    accountId: "ACC-W7WGYB",
    type: "DEPOSIT",
    amount: 5_000,
    currency: "USD",
    status: "COMPLETED",
    createdAt: "2026-06-04T10:00:00.000Z",
    completedAt: "2026-06-04T10:12:00.000Z",
    reference: "Bank wire — Emirates NBD",
  },
  {
    id: "TX-2",
    accountId: "ACC-W7WGYB",
    type: "INTERNAL_TRANSFER_IN",
    amount: 1_000,
    currency: "USD",
    status: "COMPLETED",
    createdAt: "2026-06-05T14:32:00.000Z",
    completedAt: "2026-06-05T14:32:01.000Z",
    reference: "From DEMO-12345",
  },
  {
    id: "TX-3",
    accountId: "ACC-W7WGYB",
    type: "WITHDRAWAL",
    amount: 800,
    currency: "USD",
    status: "PENDING",
    createdAt: "2026-06-07T16:11:00.000Z",
    reference: "USDT TRC20",
  },
];

function makeSymbol(
  symbol: string,
  description: string,
  category: Symbol["category"],
  digits: number,
  tickSize: number,
): Symbol {
  return {
    symbol,
    description,
    baseCurrency: symbol.slice(0, 3),
    quoteCurrency: symbol.slice(3, 6),
    digits,
    tickSize,
    lotMin: 0.01,
    lotMax: 100,
    lotStep: 0.01,
    swapLong: -0.5,
    swapShort: -0.3,
    margin: 100,
    contractSize: category === "FX" ? 100_000 : 1,
    category,
  };
}

function makeQuote(symbol: string, bid: number, ask: number, prevClose: number, changePct: number): Quote {
  return {
    symbol,
    bid,
    ask,
    last: (bid + ask) / 2,
    updatedAt: new Date().toISOString(),
    spread: ask - bid,
    changePct,
  };
}
