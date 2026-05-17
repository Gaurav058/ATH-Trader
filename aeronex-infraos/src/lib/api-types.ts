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
  contactPhone: string | null;
  contactAddress: string | null;
  environment: "PROD" | "STAGE" | "DEV";
  lifecycle: TenantLifecycle;
  plan: "ENTERPRISE" | "PRO" | "STANDARD";
  payment: PaymentState;
  compliance: "CONFIGURED" | "PARTIAL" | "AT_RISK" | "ESCALATED";
  security: "SAFE" | "GUARDED" | "ELEVATED" | "HIGH_RISK";
  whiteLabel: "LIVE" | "PARTIAL" | "READY" | "NONE";
  feedBindings?: Array<{ id: string; providerId: string; override: string | null; provider: FeedProvider }>;
  lpBindings?: Array<{ id: string; lpId: string; routePolicy: string; lp: LiquidityProvider }>;
};

export type FeedProvider = {
  id: string; name: string; mode: "PRIMARY" | "AGGREGATED" | "STANDBY" | "BACKUP";
  latencyMs: number; uptimePct: number; tickDelayMs: number; symbols: number;
  state: "RUNNING" | "DEGRADED" | "FAILOVER_ACTIVE" | "DOWN";
  qualityScore: number;
  // Credential governance (server-sanitized — never returns raw secrets).
  providerKey?: string | null;
  credentialRef?: string | null;            // pointer to a secret; raw values never leave server
  credentialUpdatedAt?: string | null;      // ISO timestamp of last credential rotation
  /**
   * True when EITHER an inline-encrypted secret (`credentialSecret` column
   * server-side) OR a `credentialRef` pointer is present. Use this for the
   * "SET / NOT SET" badge — `credentialRef` alone misses inline-encrypted keys.
   */
  credentialSet?: boolean;
  runtimeConfig?: Record<string, unknown> | null;
  capabilityFlags?: Record<string, unknown> | null;
  enabled?: boolean;
  lastConnectionTestAt?: string | null;
  lastConnectionTestStatus?: string | null;
  lastConnectionTestDetail?: string | null;
};

export type FeedConnectionTestResult = {
  providerId: string;
  providerKey: string | null;
  ok: boolean;
  status: "ok" | "misconfigured" | "unsupported" | "failed";
  detail: string;
  testedAt: string;
};

export type LiquidityProvider = {
  id: string; name: string; region: string;
  environment: "PROD" | "STAGE" | "DEV";
  bridge: "FIX_4_4" | "FIX_5_0" | "PROPRIETARY" | "REST";
  state: "RUNNING" | "DEGRADED" | "FAILOVER_ACTIVE" | "DOWN";
  avgSpread: number; rejectRate: number; slippageBps: number; routePolicies: number;
  // Credential governance — mirrors FeedProvider model (server-sanitized).
  enabled?: boolean;
  providerKey?: string | null;
  credentialRef?: string | null;
  credentialUpdatedAt?: string | null;
  /**
   * True when EITHER an inline-encrypted secret OR a credentialRef pointer is
   * present server-side. See the FeedProvider type for rationale.
   */
  credentialSet?: boolean;
  runtimeConfig?: Record<string, unknown> | null;
  capabilityFlags?: Record<string, unknown> | null;
  lastConnectionTestAt?: string | null;
  lastConnectionTestStatus?: string | null;
  lastConnectionTestDetail?: string | null;
};

export type LpConnectionTestResult = {
  lpId: string;
  providerKey: string | null;
  ok: boolean;
  status: "ok" | "misconfigured" | "unsupported" | "failed";
  detail: string;
  testedAt: string;
  /** Adapter-level diagnostic blob — FIX msg type, REST status code, host/port, etc. */
  protocolDetail?: Record<string, unknown> | null;
};

export type Account = {
  id: string; tenantId: string; clientId: string;
  type: "LIVE" | "DEMO"; server: string; currency: string; leverage: string;
  balance: number; equity: number; freeMargin: number; marginLevel: number;
  status: "ACTIVE" | "LOCKED" | "CLOSED";
};

export type Trade = {
  id: string; accountId: string; tenantId: string;
  symbol: string; side: "BUY" | "SELL"; volume: number;
  openPrice: number; closePrice: number | null;
  profit: number | null; status: "OPEN" | "CLOSED";
  openedAt: string; closedAt: string | null;
};

export type Invoice = {
  id: string; tenantId: string; period: string; amount: number;
  payment: PaymentState; dueAt: string; paidAt: string | null;
};

export type SupportTicket = {
  id: string; tenantId: string;
  category: string; module: string;
  priority: "P1" | "P2" | "P3" | "P4";
  severity: string;
  status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "WAITING" | "RESOLVED";
  assignee: string | null;
  sla: "ON_TRACK" | "DUE_SOON" | "BREACHED";
  createdAt: string;
  tenant?: { id: string; name: string } | null;
};

export type Notice = {
  id: string; tenantId: string;
  severity: string; title: string; body: string;
  publishedAt: string;
  tenant?: { id: string; name: string } | null;
};

export type AuditEntry = {
  id: string; at: string; actor: string; role: string;
  action: string; targetType: string; targetId: string | null;
  tenantId: string | null; severity: "INFO" | "WARN" | "CRIT";
};
