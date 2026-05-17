/**
 * Adapters: API DTO → existing frontend shapes (BrokerTenant, FeedProvider, etc).
 * Missing display-only fields (owner, criticalAlerts, outstanding…) get sensible
 * defaults so existing pages keep rendering during the migration.
 */
import type {
  BrokerTenant, FeedProvider as FPView, LiquidityProvider as LPView,
  SymbolMaster as SymView, Invoice as InvView, AuditEntry as AudView,
} from "@/types";
import type {
  Tenant, FeedProvider, LiquidityProvider, Invoice, AuditEntry,
} from "./api-types";

export function toBrokerTenant(t: Tenant): BrokerTenant {
  return {
    id: t.id,
    name: t.name,
    legalEntity: t.legalEntity ?? "—",
    region: t.region,
    primaryDomain: t.primaryDomain ?? "—",
    contactPhone: t.contactPhone ?? null,
    contactAddress: t.contactAddress ?? null,
    lifecycle: (t.lifecycle === "APPROVED" ? "READY" : t.lifecycle) as BrokerTenant["lifecycle"],
    launch: t.lifecycle === "LIVE" ? "LIVE" : "CONFIGURING",
    environment: t.environment,
    lastActivity: "—",
    plan: t.plan,
    payment: t.payment as BrokerTenant["payment"],
    billingCycle: "MONTHLY",
    nextRenewal: "—",
    outstanding: 0,
    compliance: t.compliance as BrokerTenant["compliance"],
    kyc: "FULL",
    security: t.security as BrokerTenant["security"],
    criticalAlerts: 0,
    modulesActive: 0,
    feed: "RUNNING",
    integrations: 0,
    whiteLabel: t.whiteLabel === "NONE" ? "DRAFT" : (t.whiteLabel as BrokerTenant["whiteLabel"]),
    owner: "—",
    supportEngineer: "—",
    lastUpdatedBy: "system",
  };
}

export function toFeedProvider(p: FeedProvider): FPView {
  return {
    id: p.id, name: p.name, type: p.mode,
    latencyMs: p.latencyMs, uptimePct: p.uptimePct, tickDelayMs: p.tickDelayMs,
    symbols: p.symbols, connectedTenants: 0, state: p.state,
    qualityScore: p.qualityScore,
    // Pass credential governance fields through verbatim.
    providerKey: p.providerKey ?? null,
    credentialRef: p.credentialRef ?? null,
    credentialUpdatedAt: p.credentialUpdatedAt ?? null,
    // `credentialSet` is the source-of-truth for the "SET / NOT SET" badge.
    // Fall back to `credentialRef` presence if an older API build hasn't been
    // deployed yet (defense against brief wire-format skew during rolling deploys).
    credentialSet: p.credentialSet ?? Boolean(p.credentialRef),
    runtimeConfig: p.runtimeConfig ?? null,
    capabilityFlags: p.capabilityFlags ?? null,
    enabled: p.enabled,
    lastConnectionTestAt: p.lastConnectionTestAt ?? null,
    lastConnectionTestStatus: p.lastConnectionTestStatus ?? null,
    lastConnectionTestDetail: p.lastConnectionTestDetail ?? null,
  };
}

export function toLP(l: LiquidityProvider): LPView {
  const bridgeMap: Record<string, LPView["bridge"]> = {
    FIX_4_4: "FIX 4.4", FIX_5_0: "FIX 5.0", PROPRIETARY: "PROPRIETARY", REST: "REST",
  };
  return {
    id: l.id, name: l.name, region: l.region, environment: l.environment,
    bridge: bridgeMap[l.bridge] ?? "REST", state: l.state,
    avgSpread: l.avgSpread, rejectRate: l.rejectRate, slippageBps: l.slippageBps,
    routePolicies: l.routePolicies, boundTenants: 0,
    // Credential governance — pass through verbatim (server-sanitized).
    enabled: l.enabled,
    providerKey: l.providerKey ?? null,
    credentialRef: l.credentialRef ?? null,
    credentialUpdatedAt: l.credentialUpdatedAt ?? null,
    credentialSet: l.credentialSet ?? Boolean(l.credentialRef),
    runtimeConfig: l.runtimeConfig ?? null,
    capabilityFlags: l.capabilityFlags ?? null,
    lastConnectionTestAt: l.lastConnectionTestAt ?? null,
    lastConnectionTestStatus: l.lastConnectionTestStatus ?? null,
    lastConnectionTestDetail: l.lastConnectionTestDetail ?? null,
  };
}

export function toSymbol(s: {
  code: string; description: string; group: SymView["group"];
  pipSize: number; contractSize: number; digits: number;
  tenantsMapped: number; health: SymView["health"];
}): SymView {
  return { ...s, status: "ACTIVE" };
}

export function toInvoice(i: Invoice): InvView {
  return {
    id: i.id, tenantId: i.tenantId, broker: i.tenantId,
    period: i.period, amount: Number(i.amount) || 0,
    payment: i.payment as InvView["payment"],
    dueAt: i.dueAt.slice(0, 10),
    paidAt: i.paidAt?.slice(0, 10) ?? null,
  };
}

export function toAudit(a: AuditEntry): AudView {
  return {
    id: a.id, at: a.at.replace("T", " ").slice(0, 16),
    actor: a.actor, role: a.role, action: a.action,
    target: a.targetType + (a.targetId ? `:${a.targetId}` : ""),
    severity: a.severity,
  };
}
