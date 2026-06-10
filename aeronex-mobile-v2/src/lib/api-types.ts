/**
 * AeroNex Mobile — API Types
 *
 * MIRROR of aeronex-client-terminal/src/lib/api-types.ts.
 *
 * Long-term, move this to a shared internal package `@aeronex/types`
 * published from aeronex-api/src/types so backend changes propagate to
 * both web and mobile at once. For v0.1 we duplicate to ship fast.
 */

export type AccountStatus = "ACTIVE" | "FROZEN" | "CLOSED" | "PENDING";
export type AccountType = "LIVE" | "DEMO";

export type Account = {
  id: string;
  code: string;
  status: AccountStatus;
  type: AccountType;
  tenantId: string;
  clientId: string;
  baseCurrency: string;
  leverage: number;
  balance: number;
  equity: number;
  openPnL: number;
  marginUsed: number;
  marginLevel: number | null;
  positionMode?: "NETTING" | "HEDGING";
};

export type Symbol = {
  symbol: string;
  description: string;
  baseCurrency: string;
  quoteCurrency: string;
  digits: number;
  tickSize: number;
  lotMin: number;
  lotMax: number;
  lotStep: number;
  swapLong: number;
  swapShort: number;
  margin: number;
  contractSize: number;
  category: "FX" | "METAL" | "ENERGY" | "CRYPTO" | "INDEX" | "STOCK" | "COMMODITY";
};

export type Quote = {
  symbol: string;
  bid: number;
  ask: number;
  last?: number;
  updatedAt: string;
  spread?: number;
  high?: number;
  low?: number;
  changePct?: number;
  /**
   * Where the tick came from. `live` = real provider feed (Twelve Data etc).
   * `simulated` = backend synthesized fallback walker (provider exhausted or
   * symbol unmapped). UI MUST flag simulated rows so traders aren't misled.
   */
  provenance?: "live" | "simulated";
};

export type Candle = {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type OrderSide = "BUY" | "SELL";
export type OrderType = "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
export type OrderStatus = "OPEN" | "PENDING" | "FILLED" | "CANCELLED" | "REJECTED";

export type Order = {
  id: string;
  accountId: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  volume: number;
  openPrice: number;
  sl?: number;
  tp?: number;
  status: OrderStatus;
  createdAt: string;
  filledAt?: string;
};

export type Position = {
  id: string;
  accountId: string;
  symbol: string;
  side: OrderSide;
  volume: number;
  openPrice: number;
  currentPrice: number;
  sl?: number;
  tp?: number;
  pnl: number;
  swap: number;
  commission: number;
  openedAt: string;
};

export type Transaction = {
  id: string;
  accountId: string;
  type: "DEPOSIT" | "WITHDRAWAL" | "INTERNAL_TRANSFER_IN" | "INTERNAL_TRANSFER_OUT" | "FEE" | "BONUS";
  amount: number;
  currency: string;
  status: "PENDING" | "COMPLETED" | "FAILED" | "REJECTED";
  createdAt: string;
  completedAt?: string;
  reference?: string;
};

export type KycStatus = "NONE" | "PENDING" | "BASIC" | "FULL" | "REJECTED";

export type KycSubmission = {
  id: string;
  tierRequested: "BASIC" | "FULL";
  status: "PENDING" | "APPROVED" | "REJECTED";
  documents: Array<{
    kind: "GOVERNMENT_ID" | "PROOF_OF_ADDRESS" | "PROOF_OF_FUNDS" | "SELFIE" | "OTHER";
    filename: string;
    url: string;
  }>;
  reviewerNote?: string;
  createdAt: string;
  reviewedAt?: string;
};

export type Notice = {
  id: string;
  title: string;
  body: string;
  severity: "INFO" | "WARN" | "CRIT";
  createdAt: string;
  readAt?: string;
};

export type FeatureState = "ENABLED" | "DISABLED" | "RESTRICTED" | "HIDDEN";
export type FeatureMap = Record<string, FeatureState>;
