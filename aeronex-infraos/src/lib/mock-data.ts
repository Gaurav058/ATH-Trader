import type {
  BrokerTenant, FeedProvider, LiquidityProvider, SymbolMaster,
  HealthService, Invoice, AuditEntry, SecurityEvent, SupportTicket, Incident
} from "@/types";

export const tenants: BrokerTenant[] = [
  {
    id: "BRK-1001", name: "Halcyon Markets", legalEntity: "Halcyon Markets Ltd (SC)",
    region: "MEA", primaryDomain: "trade.halcyonfx.com",
    lifecycle: "LIVE", launch: "LIVE", environment: "PROD", lastActivity: "2026-04-15 08:42",
    plan: "ENTERPRISE", payment: "PAID", billingCycle: "ANNUAL",
    nextRenewal: "2026-12-01", outstanding: 0,
    compliance: "CONFIGURED", kyc: "FULL", security: "SAFE", criticalAlerts: 0,
    modulesActive: 12, feed: "RUNNING", integrations: 6, whiteLabel: "LIVE",
    owner: "N. Osei", supportEngineer: "R. Kaur", lastUpdatedBy: "system",
  },
  {
    id: "BRK-1002", name: "NovaTrust FX", legalEntity: "NovaTrust Holdings BVI",
    region: "APAC", primaryDomain: "portal.novatrustfx.com",
    lifecycle: "LIVE", launch: "LIVE", environment: "PROD", lastActivity: "2026-04-15 08:10",
    plan: "PRO", payment: "DUE_SOON", billingCycle: "QUARTERLY",
    nextRenewal: "2026-04-28", outstanding: 4200,
    compliance: "CONFIGURED", kyc: "FULL", security: "GUARDED", criticalAlerts: 1,
    modulesActive: 10, feed: "RUNNING", integrations: 5, whiteLabel: "LIVE",
    owner: "L. Tan", supportEngineer: "M. Alvarez", lastUpdatedBy: "L. Tan",
  },
  {
    id: "BRK-1003", name: "Meridian Capital", legalEntity: "Meridian Capital PLC",
    region: "EU", primaryDomain: "trade.meridiancap.eu",
    lifecycle: "RESTRICTED", launch: "LIVE", environment: "PROD", lastActivity: "2026-04-15 06:55",
    plan: "PRO", payment: "OVERDUE", billingCycle: "MONTHLY",
    nextRenewal: "2026-04-10", outstanding: 9750,
    compliance: "AT_RISK", kyc: "FULL", security: "ELEVATED", criticalAlerts: 3,
    modulesActive: 9, feed: "DEGRADED", integrations: 4, whiteLabel: "LIVE",
    owner: "V. Okafor", supportEngineer: "R. Kaur", lastUpdatedBy: "compliance-bot",
  },
  {
    id: "BRK-1004", name: "Coastline Prime", legalEntity: "Coastline Prime Ltd",
    region: "LATAM", primaryDomain: "platform.coastlineprime.io",
    lifecycle: "LIVE", launch: "POST_LAUNCH", environment: "PROD", lastActivity: "2026-04-15 07:30",
    plan: "STANDARD", payment: "PAID", billingCycle: "MONTHLY",
    nextRenewal: "2026-05-01", outstanding: 0,
    compliance: "CONFIGURED", kyc: "FULL", security: "SAFE", criticalAlerts: 0,
    modulesActive: 7, feed: "RUNNING", integrations: 3, whiteLabel: "LIVE",
    owner: "D. Rivera", supportEngineer: "M. Alvarez", lastUpdatedBy: "D. Rivera",
  },
  {
    id: "BRK-1005", name: "Aegis Global", legalEntity: "Aegis Global Holdings",
    region: "MEA", primaryDomain: "terminal.aegisglobal.io",
    lifecycle: "ONBOARDING", launch: "CONFIGURING", environment: "STAGE", lastActivity: "2026-04-15 04:12",
    plan: "ENTERPRISE", payment: "PAID", billingCycle: "ANNUAL",
    nextRenewal: "2027-04-01", outstanding: 0,
    compliance: "PARTIAL", kyc: "BASIC", security: "GUARDED", criticalAlerts: 0,
    modulesActive: 6, feed: "RUNNING", integrations: 2, whiteLabel: "PARTIAL",
    owner: "N. Osei", supportEngineer: "R. Kaur", lastUpdatedBy: "provisioning",
  },
  {
    id: "BRK-1006", name: "Orbital FX", legalEntity: "Orbital FX OU",
    region: "EU", primaryDomain: "trade.orbitalfx.eu",
    lifecycle: "QA_REVIEW", launch: "QA", environment: "STAGE", lastActivity: "2026-04-14 18:20",
    plan: "PRO", payment: "PAID", billingCycle: "QUARTERLY",
    nextRenewal: "2026-07-01", outstanding: 0,
    compliance: "PARTIAL", kyc: "BASIC", security: "SAFE", criticalAlerts: 0,
    modulesActive: 8, feed: "RUNNING", integrations: 4, whiteLabel: "READY",
    owner: "L. Tan", supportEngineer: "M. Alvarez", lastUpdatedBy: "qa-bot",
  },
  {
    id: "BRK-1007", name: "Sentinel Trade", legalEntity: "Sentinel Trade Co.",
    region: "APAC", primaryDomain: "—",
    lifecycle: "SUSPENDED", launch: "POST_LAUNCH", environment: "PROD", lastActivity: "2026-04-12 22:00",
    plan: "STANDARD", payment: "SUSPENDED_BILLING", billingCycle: "MONTHLY",
    nextRenewal: "—", outstanding: 14200,
    compliance: "ESCALATED", kyc: "FULL", security: "HIGH_RISK", criticalAlerts: 5,
    modulesActive: 0, feed: "DOWN", integrations: 0, whiteLabel: "LIVE",
    owner: "V. Okafor", supportEngineer: "R. Kaur", lastUpdatedBy: "billing-suspend-job",
  },
];

export const feedProviders: FeedProvider[] = [
  { id: "FP-001", name: "OneZero Feed Core", type: "PRIMARY", latencyMs: 3.2, uptimePct: 99.98, tickDelayMs: 8, symbols: 842, connectedTenants: 6, state: "RUNNING", qualityScore: 98 },
  { id: "FP-002", name: "PrimeXM Stream", type: "AGGREGATED", latencyMs: 4.1, uptimePct: 99.91, tickDelayMs: 12, symbols: 910, connectedTenants: 5, state: "RUNNING", qualityScore: 96 },
  { id: "FP-003", name: "Integral OCX Backup", type: "STANDBY", latencyMs: 5.6, uptimePct: 99.82, tickDelayMs: 18, symbols: 720, connectedTenants: 4, state: "RUNNING", qualityScore: 92 },
  { id: "FP-004", name: "Cboe FX Cold", type: "BACKUP", latencyMs: 7.9, uptimePct: 99.60, tickDelayMs: 28, symbols: 640, connectedTenants: 2, state: "DEGRADED", qualityScore: 78 },
  { id: "FP-005", name: "Barchart Reference", type: "AGGREGATED", latencyMs: 9.3, uptimePct: 98.90, tickDelayMs: 40, symbols: 1250, connectedTenants: 3, state: "FAILOVER_ACTIVE", qualityScore: 71 },
];

export const lps: LiquidityProvider[] = [
  { id: "LP-01", name: "FXMarketNet Prime", region: "Global", environment: "PROD", bridge: "FIX 4.4", state: "RUNNING", avgSpread: 0.32, rejectRate: 0.8, slippageBps: 2.1, routePolicies: 4, boundTenants: 5 },
  { id: "LP-02", name: "PrimeFX Liquidity", region: "EU", environment: "PROD", bridge: "FIX 5.0", state: "RUNNING", avgSpread: 0.28, rejectRate: 0.6, slippageBps: 1.8, routePolicies: 3, boundTenants: 4 },
  { id: "LP-03", name: "CoreDepth Aggregator", region: "APAC", environment: "PROD", bridge: "PROPRIETARY", state: "DEGRADED", avgSpread: 0.41, rejectRate: 1.4, slippageBps: 3.2, routePolicies: 2, boundTenants: 3 },
  { id: "LP-04", name: "TrueEight Execution", region: "MEA", environment: "STAGE", bridge: "FIX 4.4", state: "RUNNING", avgSpread: 0.36, rejectRate: 0.9, slippageBps: 2.4, routePolicies: 2, boundTenants: 2 },
  { id: "LP-05", name: "Harbor REST Gateway", region: "LATAM", environment: "PROD", bridge: "REST", state: "FAILOVER_ACTIVE", avgSpread: 0.52, rejectRate: 1.9, slippageBps: 4.0, routePolicies: 1, boundTenants: 1 },
];

export const symbols: SymbolMaster[] = [
  { code: "EURUSD", description: "Euro vs US Dollar", group: "FX", pipSize: 0.0001, contractSize: 100000, digits: 5, status: "ACTIVE", tenantsMapped: 7, health: "HEALTHY" },
  { code: "GBPUSD", description: "Pound vs US Dollar", group: "FX", pipSize: 0.0001, contractSize: 100000, digits: 5, status: "ACTIVE", tenantsMapped: 7, health: "HEALTHY" },
  { code: "USDJPY", description: "US Dollar vs Yen", group: "FX", pipSize: 0.01, contractSize: 100000, digits: 3, status: "ACTIVE", tenantsMapped: 7, health: "DELAYED" },
  { code: "XAUUSD", description: "Gold Spot", group: "METALS", pipSize: 0.01, contractSize: 100, digits: 2, status: "ACTIVE", tenantsMapped: 7, health: "HEALTHY" },
  { code: "XAGUSD", description: "Silver Spot", group: "METALS", pipSize: 0.001, contractSize: 5000, digits: 3, status: "ACTIVE", tenantsMapped: 5, health: "MAPPING_CONFLICT" },
  { code: "US30", description: "Dow Jones 30", group: "INDICES", pipSize: 0.1, contractSize: 1, digits: 1, status: "ACTIVE", tenantsMapped: 6, health: "HEALTHY" },
  { code: "NAS100", description: "Nasdaq 100", group: "INDICES", pipSize: 0.1, contractSize: 1, digits: 1, status: "ACTIVE", tenantsMapped: 6, health: "HEALTHY" },
  { code: "BTCUSD", description: "Bitcoin vs USD", group: "CRYPTO", pipSize: 0.01, contractSize: 1, digits: 2, status: "ACTIVE", tenantsMapped: 4, health: "DELAYED" },
  { code: "ETHUSD", description: "Ether vs USD", group: "CRYPTO", pipSize: 0.01, contractSize: 1, digits: 2, status: "ACTIVE", tenantsMapped: 4, health: "HEALTHY" },
  { code: "WTI",    description: "WTI Crude Oil",  group: "COMMODITIES", pipSize: 0.01, contractSize: 1000, digits: 2, status: "ACTIVE", tenantsMapped: 3, health: "FEED_MISSING" },
];

export const services: HealthService[] = [
  { name: "Core API",                 group: "APP",       uptime30: 99.97, incidents7: 0, state: "RUNNING", weight: 10 },
  { name: "Auth Gateway",             group: "APP",       uptime30: 99.99, incidents7: 0, state: "RUNNING", weight: 9 },
  { name: "Feed Aggregator",          group: "TRADING",   uptime30: 99.91, incidents7: 1, state: "DEGRADED", weight: 10 },
  { name: "Bridge Router",            group: "TRADING",   uptime30: 99.95, incidents7: 0, state: "RUNNING", weight: 9 },
  { name: "Chart Service",            group: "TRADING",   uptime30: 99.82, incidents7: 2, state: "DEGRADED", weight: 6 },
  { name: "Broker Portal Edge",       group: "TENANT",    uptime30: 99.96, incidents7: 0, state: "RUNNING", weight: 7 },
  { name: "Client Portal Edge",       group: "TENANT",    uptime30: 99.94, incidents7: 0, state: "RUNNING", weight: 7 },
  { name: "Domain/SSL Resolver",      group: "TENANT",    uptime30: 99.90, incidents7: 0, state: "RUNNING", weight: 5 },
  { name: "Invoicing Worker",         group: "FINOPS",    uptime30: 99.80, incidents7: 1, state: "RUNNING", weight: 6 },
  { name: "Payment Webhook Bus",      group: "FINOPS",    uptime30: 99.70, incidents7: 1, state: "DEGRADED", weight: 6 },
  { name: "Email Gateway",            group: "MESSAGING", uptime30: 99.92, incidents7: 0, state: "RUNNING", weight: 4 },
  { name: "Notification Queue",       group: "MESSAGING", uptime30: 99.88, incidents7: 0, state: "RUNNING", weight: 4 },
  { name: "Admin Login Shield",       group: "SECURITY",  uptime30: 99.99, incidents7: 0, state: "RUNNING", weight: 8 },
];

export const invoices: Invoice[] = [
  { id: "INV-20260401-001", tenantId: "BRK-1001", broker: "Halcyon Markets",   period: "2026-03",  amount: 38500, payment: "PAID",     dueAt: "2026-04-10", paidAt: "2026-04-02" },
  { id: "INV-20260401-002", tenantId: "BRK-1002", broker: "NovaTrust FX",      period: "2026-Q1",  amount: 24200, payment: "DUE_SOON", dueAt: "2026-04-28", paidAt: null },
  { id: "INV-20260401-003", tenantId: "BRK-1003", broker: "Meridian Capital",  period: "2026-03",  amount:  9750, payment: "OVERDUE",  dueAt: "2026-04-10", paidAt: null },
  { id: "INV-20260401-004", tenantId: "BRK-1004", broker: "Coastline Prime",   period: "2026-03",  amount:  5200, payment: "PAID",     dueAt: "2026-04-10", paidAt: "2026-04-06" },
  { id: "INV-20260401-005", tenantId: "BRK-1007", broker: "Sentinel Trade",    period: "2026-02",  amount: 14200, payment: "SUSPENDED_BILLING", dueAt: "2026-03-10", paidAt: null },
];

export const audit: AuditEntry[] = [
  { id: "AU-01", at: "2026-04-15 08:40", actor: "N. Osei",      role: "Provider Admin",  action: "Tenant lifecycle: LIVE",              target: "BRK-1001",  severity: "INFO" },
  { id: "AU-02", at: "2026-04-15 08:10", actor: "billing-job",  role: "System",          action: "Grace period applied",                 target: "BRK-1002",  severity: "WARN" },
  { id: "AU-03", at: "2026-04-15 07:22", actor: "compliance-bot", role: "System",        action: "Compliance state: AT_RISK",            target: "BRK-1003",  severity: "WARN" },
  { id: "AU-04", at: "2026-04-15 06:45", actor: "R. Kaur",      role: "Support",         action: "Feed failover FP-001 → FP-002",         target: "BRK-1003",  severity: "CRIT" },
  { id: "AU-05", at: "2026-04-14 22:10", actor: "suspend-job",  role: "System",          action: "Lifecycle: SUSPENDED (billing)",        target: "BRK-1007",  severity: "CRIT" },
  { id: "AU-06", at: "2026-04-14 20:30", actor: "L. Tan",       role: "Provider Admin",  action: "White label LIVE",                      target: "BRK-1002",  severity: "INFO" },
];

export const securityEvents: SecurityEvent[] = [
  { id: "SE-01", at: "2026-04-15 08:31", type: "ADMIN_LOGIN_ANOMALY", actor: "admin@aegisglobal.io", source: "IP 102.89.x.x / LG", severity: "GUARDED",  resolved: false },
  { id: "SE-02", at: "2026-04-15 04:02", type: "BRUTE_FORCE",          actor: "support@sentineltrade.co", source: "IP 45.11.x.x",    severity: "HIGH_RISK", resolved: false },
  { id: "SE-03", at: "2026-04-14 19:10", type: "CERT_EXPIRY",          actor: "trade.meridiancap.eu", source: "ACME",               severity: "ELEVATED", resolved: false },
  { id: "SE-04", at: "2026-04-14 12:20", type: "FAILED_2FA",           actor: "ops@novatrustfx.com",  source: "Portal",             severity: "SAFE",     resolved: true  },
  { id: "SE-05", at: "2026-04-13 23:41", type: "SECRET_EXPIRY",        actor: "lp-bridge/trueeight",  source: "Vault",              severity: "ELEVATED", resolved: false },
];

export const tickets: SupportTicket[] = [
  { id: "TCK-9001", tenantId: "BRK-1003", broker: "Meridian Capital",  category: "FEED",     module: "Feed & Bridge",   priority: "P1", severity: "CRIT", status: "IN_PROGRESS", assignee: "R. Kaur",    createdAt: "2026-04-15 06:40", firstResponseDue: "2026-04-15 07:10", sla: "BREACHED" },
  { id: "TCK-9002", tenantId: "BRK-1002", broker: "NovaTrust FX",      category: "BILLING",  module: "Invoicing",       priority: "P2", severity: "MED",  status: "ASSIGNED",    assignee: "M. Alvarez", createdAt: "2026-04-15 05:10", firstResponseDue: "2026-04-15 09:10", sla: "ON_TRACK" },
  { id: "TCK-9003", tenantId: "BRK-1005", broker: "Aegis Global",      category: "BRANDING", module: "White Label",     priority: "P3", severity: "LOW",  status: "WAITING",     assignee: "M. Alvarez", createdAt: "2026-04-14 18:30", firstResponseDue: "2026-04-15 14:30", sla: "ON_TRACK" },
  { id: "TCK-9004", tenantId: "BRK-1006", broker: "Orbital FX",        category: "INTEGRATION", module: "LP Bridge",    priority: "P2", severity: "HIGH", status: "OPEN",        assignee: "—",          createdAt: "2026-04-15 07:55", firstResponseDue: "2026-04-15 11:55", sla: "DUE_SOON" },
];

export const incidents: Incident[] = [
  { id: "INC-4411", title: "Feed Aggregator tick delay spike",        service: "Feed Aggregator",   severity: "SEV2", status: "MITIGATED",      startedAt: "2026-04-15 06:30", tenantsImpacted: 3 },
  { id: "INC-4410", title: "Payment Webhook Bus lag",                 service: "Payment Webhook",   severity: "SEV3", status: "INVESTIGATING",  startedAt: "2026-04-15 04:02", tenantsImpacted: 2 },
  { id: "INC-4409", title: "Chart Service latency on XAUUSD",         service: "Chart Service",     severity: "SEV3", status: "IDENTIFIED",     startedAt: "2026-04-14 22:40", tenantsImpacted: 5 },
];

export const summary = {
  totalTenants: tenants.length,
  liveTenants: tenants.filter(t => t.lifecycle === "LIVE").length,
  restricted: tenants.filter(t => t.lifecycle === "RESTRICTED" || t.lifecycle === "SUSPENDED").length,
  overduePayments: tenants.filter(t => ["OVERDUE","SUSPENSION_RISK","SUSPENDED_BILLING"].includes(t.payment)).length,
  openIncidents: incidents.filter(i => i.status !== "RESOLVED").length,
  criticalAlerts: tenants.reduce((s,t) => s + t.criticalAlerts, 0),
  healthScore: 92, // weighted
};
