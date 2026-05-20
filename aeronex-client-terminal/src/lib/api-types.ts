/**
 * Minimal DTO shapes returned by the AeroNex API.
 * Keep in sync with aeronex-api/prisma/schema.prisma.
 */

export type TenantLifecycle =
  | "DRAFT" | "ONBOARDING" | "QA_REVIEW" | "APPROVED" | "LIVE"
  | "RESTRICTED" | "SUSPENDED" | "OFFBOARDING" | "ARCHIVED" | "TERMINATED" | "MIGRATING";

export type PaymentState =
  | "PAID" | "DUE_SOON" | "OVERDUE" | "SUSPENDED_BILLING" | "REFUNDED" | "CHARGEBACK";

export type Tenant = {
  id: string;
  name: string;
  legalEntity: string | null;
  region: string;
  primaryDomain: string | null;
  environment: "PROD" | "STAGE" | "DEV";
  lifecycle: TenantLifecycle;
  plan: "ENTERPRISE" | "PRO" | "STANDARD";
  payment: PaymentState;
  compliance: "CONFIGURED" | "PARTIAL" | "AT_RISK" | "ESCALATED";
  security: "SAFE" | "GUARDED" | "ELEVATED" | "HIGH_RISK";
  whiteLabel: "LIVE" | "PARTIAL" | "READY" | "NONE";
};

export type FeedProvider = {
  id: string; name: string; mode: "PRIMARY" | "AGGREGATED" | "STANDBY" | "BACKUP";
  latencyMs: number; uptimePct: number; tickDelayMs: number; symbols: number;
  state: "RUNNING" | "DEGRADED" | "FAILOVER_ACTIVE" | "DOWN";
  qualityScore: number;
};

export type LiquidityProvider = {
  id: string; name: string; region: string;
  environment: "PROD" | "STAGE" | "DEV";
  bridge: "FIX_4_4" | "FIX_5_0" | "PROPRIETARY" | "REST";
  state: "RUNNING" | "DEGRADED" | "FAILOVER_ACTIVE" | "DOWN";
  avgSpread: number; rejectRate: number; slippageBps: number; routePolicies: number;
};

export type Account = {
  id: string; tenantId: string; clientId: string;
  type: "LIVE" | "DEMO"; server: string; currency: string; leverage: string;
  balance: number; equity: number; freeMargin: number; marginLevel: number | null;
  status: "ACTIVE" | "READ_ONLY" | "FROZEN" | "CLOSED";
};

export type Trade = {
  id: string; accountId: string; tenantId: string;
  symbol: string; side: "BUY" | "SELL"; volume: number;
  type?: "MARKET" | "LIMIT" | "STOP";
  openPrice: number; closePrice: number | null;
  pnl: number; sl: number | null; tp: number | null;
  status: "OPEN" | "PENDING" | "CLOSED" | "CANCELED" | "REJECTED";
  openedAt: string; closedAt: string | null;
  // G11 (Phase 2D) — present on CLOSED rows only. `swap` is the sum of
  // nightly financing charges; `grossPnl` is pnl − swap (entry-vs-exit
  // price math without overnight carry).
  swap?: number;
  grossPnl?: number;
};

export type Invoice = {
  id: string; tenantId: string; period: string; amount: number;
  payment: PaymentState; dueAt: string; paidAt: string | null;
};

export type AuditEntry = {
  id: string; at: string; actor: string; role: string;
  action: string; targetType: string; targetId: string | null;
  tenantId: string | null; severity: "INFO" | "WARN" | "CRIT";
};
