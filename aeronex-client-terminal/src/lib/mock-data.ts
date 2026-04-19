import type {
  Account, Candle, HistoryItem, Notice, Order, Position, Symbol, Ticket, Transaction,
} from "@/types";

export const symbols: Symbol[] = [
  { symbol: "XAUUSD",  name: "Gold",           group: "Metals",  bid: 1962.40, ask: 1962.62, change: +4.20, changePct: +0.21, spread: 2.2, favorite: true },
  { symbol: "EURUSD",  name: "Euro / USD",     group: "FX",      bid: 1.0836,  ask: 1.0837,  change: -0.0006, changePct: -0.06, spread: 1.0, favorite: true },
  { symbol: "GBPUSD",  name: "Pound / USD",    group: "FX",      bid: 1.2631,  ask: 1.2633,  change: -0.0014, changePct: -0.11, spread: 2.0 },
  { symbol: "USDJPY",  name: "USD / Yen",      group: "FX",      bid: 149.74,  ask: 149.76,  change: -0.08, changePct: -0.05, spread: 2.0 },
  { symbol: "AUDUSD",  name: "Aussie / USD",   group: "FX",      bid: 0.6541,  ask: 0.6542,  change: +0.0005, changePct: +0.08, spread: 1.0 },
  { symbol: "US30",    name: "Dow Jones 30",   group: "Indices", bid: 34185,   ask: 34187,   change: -25, changePct: -0.07, spread: 2.0 },
  { symbol: "NAS100",  name: "Nasdaq 100",     group: "Indices", bid: 15420,   ask: 15422,   change: +48, changePct: +0.31, spread: 2.0 },
  { symbol: "BTCUSD",  name: "Bitcoin",        group: "Crypto",  bid: 43510,   ask: 43530,   change: +390, changePct: +0.90, spread: 20, favorite: true },
  { symbol: "ETHUSD",  name: "Ethereum",       group: "Crypto",  bid: 2321,    ask: 2323,    change: +18, changePct: +0.78, spread: 2 },
  { symbol: "WTI",     name: "Crude Oil WTI",  group: "Commodities", bid: 78.42, ask: 78.47, change: -0.12, changePct: -0.15, spread: 5 },
];

// Synthetic OHLC candles for the chart (H1 on XAUUSD). Deterministic.
export const candles: Candle[] = (() => {
  const out: Candle[] = [];
  let p = 1948;
  const now = Date.now();
  for (let i = 0; i < 80; i++) {
    const t = now - (80 - i) * 3600_000;
    const drift = Math.sin(i / 6) * 3 + Math.cos(i / 11) * 2;
    const o = p;
    const c = p + drift + (i % 7 === 0 ? 1.5 : -0.4);
    const h = Math.max(o, c) + Math.abs(Math.sin(i)) * 2.2 + 0.8;
    const l = Math.min(o, c) - Math.abs(Math.cos(i)) * 2.0 - 0.6;
    out.push({ t, o, h, l, c });
    p = c;
  }
  return out;
})();

export const positions: Position[] = [
  { id: "P-784512", symbol: "XAUUSD", side: "BUY",  volume: 1.5, openPrice: 1958.20, currentPrice: 1962.40, sl: 1950.00, tp: 1970.00, pnl: 630, margin: 2940, openTime: "11:05:22" },
  { id: "P-784530", symbol: "EURUSD", side: "SELL", volume: 2.0, openPrice: 1.0842, currentPrice: 1.0836, sl: 1.0860, tp: 1.0800, pnl: 120, margin: 1080, openTime: "11:07:41" },
  { id: "P-784644", symbol: "BTCUSD", side: "BUY",  volume: 0.2, openPrice: 43120, currentPrice: 43510, sl: 42800, tp: 44000, pnl: 78, margin: 860, openTime: "09:11:12" },
];

export const orders: Order[] = [
  { id: "O-900011", symbol: "GBPUSD", type: "BUY LIMIT",  price: 1.2580, volume: 1.0, sl: 1.2540, tp: 1.2680, status: "PENDING", created: "10:22:11" },
  { id: "O-900012", symbol: "US30",   type: "SELL STOP",  price: 34100,  volume: 0.5, sl: 34200, tp: 33900, status: "PENDING", created: "10:45:02" },
  { id: "O-900013", symbol: "ETHUSD", type: "BUY STOP",   price: 2350,   volume: 0.3, sl: 2320,  tp: 2410,  status: "PENDING", created: "11:15:49" },
];

export const history: HistoryItem[] = [
  { id: "H-5001", symbol: "XAUUSD", side: "BUY",  volume: 1.0, openPrice: 1940.5, closePrice: 1955.2, pnl: 1470, swap: -3.2, commission: -6, closed: "2026-04-12 15:32" },
  { id: "H-5002", symbol: "EURUSD", side: "SELL", volume: 1.5, openPrice: 1.0862, closePrice: 1.0841, pnl: 315, swap: -0.8, commission: -5, closed: "2026-04-12 17:10" },
  { id: "H-5003", symbol: "NAS100", side: "BUY",  volume: 0.5, openPrice: 15380,  closePrice: 15355,  pnl: -125, swap: 0, commission: -4, closed: "2026-04-13 11:44" },
];

export const transactions: Transaction[] = [
  { id: "TX-701", type: "DEPOSIT",  amount: 10000, currency: "USD", status: "PROCESSED", time: "2026-04-10 09:12", method: "Bank Wire" },
  { id: "TX-702", type: "WITHDRAW", amount: 2500,  currency: "USD", status: "PENDING",   time: "2026-04-14 14:02", method: "Bank Wire" },
  { id: "TX-703", type: "TRANSFER", amount: 1500,  currency: "USD", status: "PROCESSED", time: "2026-04-11 11:40" },
  { id: "TX-704", type: "CREDIT",   amount: 50,    currency: "USD", status: "PROCESSED", time: "2026-04-11 16:20" },
];

export const accounts: Account[] = [];

export const notices: Notice[] = [
  { id: "N-1", kind: "HOLD",  severity: "WARN", title: "Withdrawal review pending on 100891", detail: "Your recent withdrawal is under routine verification. Support will follow up within 24h.", time: "2h ago" },
  { id: "N-2", kind: "VERIFICATION", severity: "INFO", title: "Document on file expires in 30 days", detail: "Please update your proof of address before expiry to avoid disruption.", time: "1d ago" },
  { id: "N-3", kind: "SYSTEM", severity: "INFO", title: "Scheduled maintenance Sunday 02:00 UTC", detail: "Trading services will pause briefly during the maintenance window.", time: "3d ago" },
];

export const tickets: Ticket[] = [
  { id: "TK-1201", subject: "Withdrawal status inquiry", category: "FUNDS", status: "OPEN", created: "2026-04-14 14:05", lastMessage: "Thanks — we are reviewing." },
  { id: "TK-1187", subject: "Leverage change request", category: "ACCOUNT", status: "PENDING", created: "2026-04-12 10:21", lastMessage: "Additional documents requested." },
  { id: "TK-1150", subject: "2FA reset after phone change", category: "SECURITY", status: "RESOLVED", created: "2026-04-08 09:10", lastMessage: "Resolved — thank you." },
];
