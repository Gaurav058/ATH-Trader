export type Timeframe = "M1" | "M5" | "M15" | "H1" | "H4" | "D1" | "W1";
export type TradeSide = "BUY" | "SELL";

export interface Symbol {
  symbol: string;
  name: string;
  group: "FX" | "Metals" | "Indices" | "Crypto" | "Commodities";
  bid: number;
  ask: number;
  change: number;
  changePct: number;
  spread: number;
  favorite?: boolean;
}

export interface Candle { t: number; o: number; h: number; l: number; c: number; }

export interface ChartPoint {
  index: number;
  price: number;
}

export interface ChartAnnotation {
  id: string;
  kind: "trendline" | "hline" | "rect" | "fib";
  start: ChartPoint;
  end?: ChartPoint | null;
}

export interface Position {
  id: string;
  symbol: string;
  side: TradeSide;
  volume: number;
  openPrice: number;
  currentPrice: number;
  sl: number | null;
  tp: number | null;
  pnl: number;
  margin: number;
  openTime: string;
}

export interface Order {
  id: string;
  symbol: string;
  type: "BUY LIMIT" | "SELL LIMIT" | "BUY STOP" | "SELL STOP";
  price: number;
  volume: number;
  sl: number | null;
  tp: number | null;
  status: "PENDING" | "FILLED" | "CANCELLED" | "EXPIRED";
  created: string;
  expiry?: string;
}

export interface HistoryItem {
  id: string;
  symbol: string;
  side: TradeSide;
  volume: number;
  openPrice: number;
  closePrice: number;
  pnl: number;
  swap: number;
  commission: number;
  closed: string;
}

export interface Transaction {
  id: string;
  type: "DEPOSIT" | "WITHDRAW" | "TRANSFER" | "CREDIT";
  amount: number;
  currency: string;
  status: "PROCESSED" | "PENDING" | "REJECTED";
  time: string;
  method?: string;
}

export interface Account {
  id: string;
  type: "LIVE-ECN" | "LIVE-STD" | "LIVE-PRIME" | "DEMO-STD";
  currency: "USD" | "EUR";
  balance: number;
  equity: number;
  freeMargin: number;
  marginLevel: number | null;
  leverage: string;
  status: "ACTIVE" | "READ_ONLY" | "FROZEN";
  server: string;
  restriction?: string;
}

export interface Notice {
  id: string;
  kind: "RESTRICTION" | "HOLD" | "VERIFICATION" | "SYSTEM";
  severity: "INFO" | "WARN" | "CRIT";
  title: string;
  detail: string;
  time: string;
}

export interface Ticket {
  id: string;
  subject: string;
  category: "FUNDS" | "PLATFORM" | "ACCOUNT" | "SECURITY" | "OTHER";
  status: "OPEN" | "PENDING" | "RESOLVED";
  created: string;
  lastMessage: string;
}
