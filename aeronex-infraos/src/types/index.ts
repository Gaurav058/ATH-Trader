export type Environment = "PROD" | "STAGE" | "DEV";

export type TenantLifecycle =
  | "DRAFT" | "ONBOARDING" | "PROVISIONING" | "CONFIG_PENDING"
  | "QA_REVIEW" | "READY" | "LIVE" | "RESTRICTED"
  | "SUSPENDED" | "EXPIRED" | "ARCHIVED";

export type PaymentState = "PAID" | "DUE_SOON" | "GRACE" | "OVERDUE" | "SUSPENSION_RISK" | "SUSPENDED_BILLING";
export type ComplianceState = "NOT_CONFIGURED" | "PARTIAL" | "CONFIGURED" | "AT_RISK" | "ESCALATED";
export type SecurityState = "SAFE" | "GUARDED" | "ELEVATED" | "HIGH_RISK" | "CRITICAL";
export type ServiceState = "RUNNING" | "DEGRADED" | "DOWN" | "FAILOVER_ACTIVE" | "UNKNOWN";
export type ModuleState = "ENABLED" | "DISABLED" | "RESTRICTED" | "HIDDEN";
export type LaunchStatus = "PLANNED" | "CONFIGURING" | "QA" | "READY" | "LIVE" | "POST_LAUNCH";
export type FeedHealth = "HEALTHY" | "DELAYED" | "FEED_MISSING" | "CHART_MISSING" | "MAPPING_CONFLICT" | "DISABLED";

export interface BrokerTenant {
  id: string;                // Broker ID
  name: string;
  legalEntity: string;
  region: string;
  primaryDomain: string;
  // Operational contact captured during onboarding. Optional at the type
  // level because legacy tenants created before Phase 1 won't have these.
  contactPhone: string | null;
  contactAddress: string | null;
  lifecycle: TenantLifecycle;
  launch: LaunchStatus;
  environment: Environment;
  lastActivity: string;

  plan: "STANDARD" | "PRO" | "ENTERPRISE" | "CUSTOM";
  payment: PaymentState;
  billingCycle: "MONTHLY" | "QUARTERLY" | "ANNUAL";
  nextRenewal: string;
  outstanding: number;

  compliance: ComplianceState;
  kyc: "NONE" | "BASIC" | "FULL";
  security: SecurityState;
  criticalAlerts: number;

  modulesActive: number;
  feed: ServiceState;
  integrations: number;
  whiteLabel: "DRAFT" | "PARTIAL" | "READY" | "LIVE";

  owner: string;
  supportEngineer: string;
  lastUpdatedBy: string;
}

export interface FeedProvider {
  id: string;
  name: string;
  type: "PRIMARY" | "AGGREGATED" | "STANDBY" | "BACKUP";
  latencyMs: number;
  uptimePct: number;
  tickDelayMs: number;
  symbols: number;
  connectedTenants: number;
  state: ServiceState;
  qualityScore: number;
  // Credential governance (server-sanitized — raw secrets never reach the client).
  providerKey?: string | null;
  credentialRef?: string | null;
  credentialUpdatedAt?: string | null;
  /**
   * True when EITHER an inline-encrypted secret OR a credentialRef pointer is
   * set server-side. Authoritative signal for the "SET / NOT SET" badge.
   */
  credentialSet?: boolean;
  runtimeConfig?: Record<string, unknown> | null;
  capabilityFlags?: Record<string, unknown> | null;
  enabled?: boolean;
  lastConnectionTestAt?: string | null;
  lastConnectionTestStatus?: string | null;
  lastConnectionTestDetail?: string | null;
}

export interface LiquidityProvider {
  id: string;
  name: string;
  region: string;
  environment: Environment;
  bridge: "FIX 4.4" | "FIX 5.0" | "PROPRIETARY" | "REST";
  state: ServiceState;
  avgSpread: number;
  rejectRate: number;
  slippageBps: number;
  routePolicies: number;
  boundTenants: number;
  // Credential governance — server-sanitized; raw secrets never reach the client.
  enabled?: boolean;
  providerKey?: string | null;
  credentialRef?: string | null;
  credentialUpdatedAt?: string | null;
  /** True when an inline-encrypted secret or a credentialRef pointer is set. */
  credentialSet?: boolean;
  runtimeConfig?: Record<string, unknown> | null;
  capabilityFlags?: Record<string, unknown> | null;
  lastConnectionTestAt?: string | null;
  lastConnectionTestStatus?: string | null;
  lastConnectionTestDetail?: string | null;
}

export interface SymbolMaster {
  code: string;
  description: string;
  group: "FX" | "METALS" | "INDICES" | "CRYPTO" | "COMMODITIES" | "EQUITY";
  pipSize: number;
  contractSize: number;
  digits: number;
  status: "ACTIVE" | "DEPRECATED";
  tenantsMapped: number;
  health: FeedHealth;
}

export interface HealthService {
  name: string;
  group: "APP" | "TRADING" | "TENANT" | "FINOPS" | "MESSAGING" | "SECURITY";
  uptime30: number;
  incidents7: number;
  state: ServiceState;
  weight: number;
}

export interface Invoice {
  id: string;
  tenantId: string;
  broker: string;
  period: string;
  amount: number;
  payment: PaymentState;
  dueAt: string;
  paidAt: string | null;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  targetType?: string;
  targetId?: string | null;
  severity: "INFO" | "WARN" | "CRIT";
}

export interface SecurityEvent {
  id: string;
  at: string;
  type: "ADMIN_LOGIN_ANOMALY" | "BRUTE_FORCE" | "GEO_UNUSUAL" | "FAILED_2FA" | "IMPERSONATION" | "SECRET_EXPIRY" | "CERT_EXPIRY" | "PRIVILEGED_ANOMALY";
  actor: string;
  source: string;
  severity: SecurityState;
  resolved: boolean;
}

export interface SupportTicket {
  id: string;
  tenantId: string;
  broker: string;
  category: "FEED" | "DOMAIN" | "BILLING" | "BRANDING" | "INTEGRATION" | "GENERAL";
  module: string;
  priority: "P1" | "P2" | "P3" | "P4";
  severity: "LOW" | "MED" | "HIGH" | "CRIT";
  status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "WAITING" | "RESOLVED";
  assignee: string;
  createdAt: string;
  firstResponseDue: string;
  sla: "ON_TRACK" | "DUE_SOON" | "BREACHED";
}

export interface Incident {
  id: string;
  title: string;
  service: string;
  severity: "SEV1" | "SEV2" | "SEV3" | "SEV4";
  status: "INVESTIGATING" | "IDENTIFIED" | "MITIGATED" | "RESOLVED";
  startedAt: string;
  tenantsImpacted: number;
}
