export type RoleMode = "Admin" | "Manager";

export type Environment = "LIVE" | "DEMO" | "STAGING";

export type TradeStatus = "OPEN" | "PENDING" | "CLOSED" | "CANCELLED";
export type TradeSide = "BUY" | "SELL";

export interface Client {
  id: string;
  name: string;
  country: string;
  status: "ACTIVE" | "FROZEN" | "RESTRICTED" | "KYC_PENDING";
  owner: string;
  accounts: number;
  kyc: "VERIFIED" | "PENDING" | "REJECTED";
  restrictions: number;
  financeWarn: boolean;
  lastActivity: string;
}

export interface Account {
  id: string;
  client: string;
  group: string;
  leverage: string;
  status: "ENABLED" | "DISABLED" | "FROZEN" | "READ_ONLY";
  balance: number;
  equity: number;
  marginLevel: number | null;
  lastTrade: string;
  environment: Environment;
  warning: "NONE" | "LOW" | "MED" | "HIGH";
}

export interface Trade {
  id: string;
  account: string;
  client: string;
  symbol: string;
  side: TradeSide;
  volume: number;
  openPrice: number;
  currentPrice: number;
  sl: number | null;
  tp: number | null;
  pnl: number;
  status: TradeStatus;
  openTime: string;
}

export interface MarginAlert {
  accountId: string;
  client: string;
  equity: number;
  usedMargin: number;
  marginLevel: number;
  threshold: "WARN" | "CALL" | "STOP_OUT";
  urgency: "LOW" | "MED" | "HIGH";
}

export interface LPBridge {
  id: string;
  provider: string;
  type: "STP" | "A-Book" | "B-Book" | "Hybrid";
  connection: "LIVE" | "DEGRADED" | "DOWN";
  volume24h: number;
  fx: number;
  status: "NORMAL" | "WARN" | "CRIT";
}

export interface AuditEntry {
  id: string;
  actor: string;
  time: string;
  target: string;
  action: string;
  before?: string;
  after?: string;
  reason?: string;
  origin: "MANUAL" | "AI";
  outcome: "SUCCESS" | "FAILED" | "PENDING";
}
