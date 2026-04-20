"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useShell } from "./shell-context";
import { X, ExternalLink } from "lucide-react";
import { tenants as mockTenants, feedProviders as mockFeeds, lps as mockLps, symbols as mockSymbols, tickets as mockTickets, incidents as mockIncidents } from "@/lib/mock-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import type { Tenant, FeedProvider, SupportTicket } from "@/lib/api-types";

export function RightDrawer() {
  const { drawerOpen, setDrawerOpen, drawerEntity } = useShell();
  if (!drawerOpen || !drawerEntity) return null;
  return (
    <aside className="flex h-full w-[360px] shrink-0 flex-col border-l border-line bg-ink-900 panel-glow text-xs">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-1">Context Preview</div>
        <button onClick={() => setDrawerOpen(false)} className="rounded p-1 hover:bg-ink-800" aria-label="Close drawer"><X className="h-3.5 w-3.5" /></button>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        <DrawerBody entity={drawerEntity} />
      </div>
      <DrawerFooter entity={drawerEntity} />
    </aside>
  );
}

function DrawerFooter({ entity }: { entity: NonNullable<ReturnType<typeof useShell>["drawerEntity"]> }) {
  const router = useRouter();
  const href = getDetailHref(entity);
  if (!href) return null;
  return (
    <div className="border-t border-line p-2 flex justify-end">
      <Button size="sm" variant="outline" onClick={() => router.push(href)}>
        <ExternalLink className="mr-1 h-3 w-3" /> Open full detail
      </Button>
    </div>
  );
}

function getDetailHref(e: { kind: string; id?: string; code?: string }): string | null {
  switch (e.kind) {
    case "tenant": return `/tenants/${e.id}`;
    case "feed": return `/trading/feed-bridge/${e.id}`;
    case "incident": return `/alerts/${e.id}`;
    default: return null;
  }
}

function DrawerBody({ entity }: { entity: NonNullable<ReturnType<typeof useShell>["drawerEntity"]> }) {
  if (entity.kind === "tenant") return <TenantPreview id={entity.id!} />;
  if (entity.kind === "feed") return <FeedPreview id={entity.id!} />;
  if (entity.kind === "lp") return <LPPreview id={entity.id!} />;
  if (entity.kind === "symbol") return <SymbolPreview code={(entity as { code?: string }).code!} />;
  if (entity.kind === "ticket") return <TicketPreview id={entity.id!} />;
  if (entity.kind === "incident") return <IncidentPreview id={entity.id!} />;
  return null;
}

/* ─── Entity previews with API + mock fallback ─── */

function TenantPreview({ id }: { id: string }) {
  const { data } = useApi<Tenant>(`/api/tenants/${id}`);
  const mock = mockTenants.find(x => x.id === id);

  if (data) {
    return (
      <div className="space-y-3">
        <Section title="Identity">
          <Kv k="Broker ID" v={data.id} />
          <Kv k="Name" v={data.name} />
          <Kv k="Legal Entity" v={data.legalEntity ?? "—"} />
          <Kv k="Region" v={data.region} />
          <Kv k="Domain" v={data.primaryDomain ?? "—"} />
        </Section>
        <Section title="Operational">
          <Kv k="Lifecycle" v={<Badge tone={lifecycleTone(data.lifecycle)}>{data.lifecycle}</Badge>} />
          <Kv k="Environment" v={data.environment} />
          <Kv k="Plan" v={data.plan} />
        </Section>
        <Section title="Commercial">
          <Kv k="Payment" v={<Badge tone={paymentTone(data.payment)}>{data.payment.replace("_"," ")}</Badge>} />
          <Kv k="White Label" v={data.whiteLabel} />
        </Section>
        <Section title="Risk">
          <Kv k="Compliance" v={data.compliance} />
          <Kv k="Security" v={<Badge tone={securityTone(data.security)}>{data.security.replace("_"," ")}</Badge>} />
        </Section>
        {data.feedBindings && data.feedBindings.length > 0 && (
          <Section title="Feed Bindings">
            {data.feedBindings.map(b => (
              <Kv key={b.id} k={b.provider?.name ?? b.providerId} v={<Badge tone="info">{b.override ?? "default"}</Badge>} />
            ))}
          </Section>
        )}
        {data.lpBindings && data.lpBindings.length > 0 && (
          <Section title="LP Bindings">
            {data.lpBindings.map(b => (
              <Kv key={b.id} k={b.lp?.name ?? b.lpId} v={<Badge tone="info">{b.routePolicy}</Badge>} />
            ))}
          </Section>
        )}
      </div>
    );
  }

  if (!mock) return <p className="text-fgdim">Tenant not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Identity">
        <Kv k="Broker ID" v={mock.id} />
        <Kv k="Name" v={mock.name} />
        <Kv k="Legal Entity" v={mock.legalEntity} />
        <Kv k="Region" v={mock.region} />
        <Kv k="Domain" v={mock.primaryDomain} />
      </Section>
      <Section title="Operational">
        <Kv k="Lifecycle" v={<Badge tone={lifecycleTone(mock.lifecycle)}>{mock.lifecycle}</Badge>} />
        <Kv k="Launch" v={mock.launch} />
        <Kv k="Environment" v={mock.environment} />
      </Section>
      <Section title="Commercial">
        <Kv k="Plan" v={mock.plan} />
        <Kv k="Payment" v={<Badge tone={paymentTone(mock.payment)}>{mock.payment.replace("_"," ")}</Badge>} />
        <Kv k="Outstanding" v={`$${mock.outstanding.toLocaleString()}`} />
      </Section>
      <Section title="Risk">
        <Kv k="Compliance" v={mock.compliance} />
        <Kv k="Security" v={<Badge tone={securityTone(mock.security)}>{mock.security.replace("_"," ")}</Badge>} />
        <Kv k="Critical Alerts" v={mock.criticalAlerts} />
      </Section>
    </div>
  );
}

function FeedPreview({ id }: { id: string }) {
  const { data } = useApi<FeedProvider>(`/api/feed-providers/${id}`);
  const mock = mockFeeds.find(x => x.id === id);
  const f = data ?? mock;
  if (!f) return <p className="text-fgdim">Feed provider not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Feed Provider">
        <Kv k="Name" v={f.name} />
        <Kv k="Mode" v={data ? data.mode : mock!.type} />
        <Kv k="State" v={<Badge tone={serviceTone(f.state)}>{f.state.replace("_"," ")}</Badge>} />
      </Section>
      <Section title="Performance">
        <Kv k="Latency" v={`${f.latencyMs} ms`} />
        <Kv k="Uptime (30d)" v={`${f.uptimePct}%`} />
        <Kv k="Tick Delay" v={`${f.tickDelayMs} ms`} />
        <Kv k="Quality Score" v={f.qualityScore} />
      </Section>
      <Section title="Scope">
        <Kv k="Symbols" v={f.symbols} />
      </Section>
    </div>
  );
}

function LPPreview({ id }: { id: string }) {
  const mock = mockLps.find(x => x.id === id);
  if (!mock) return <p className="text-fgdim">LP not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Liquidity Provider">
        <Kv k="Name" v={mock.name} />
        <Kv k="Region" v={mock.region} />
        <Kv k="Environment" v={mock.environment} />
        <Kv k="Bridge" v={mock.bridge} />
        <Kv k="State" v={<Badge tone={serviceTone(mock.state)}>{mock.state.replace("_"," ")}</Badge>} />
      </Section>
      <Section title="Routing Quality">
        <Kv k="Avg Spread" v={mock.avgSpread} />
        <Kv k="Reject Rate" v={`${mock.rejectRate}%`} />
        <Kv k="Slippage" v={`${mock.slippageBps} bps`} />
        <Kv k="Route Policies" v={mock.routePolicies} />
        <Kv k="Bound Tenants" v={mock.boundTenants} />
      </Section>
    </div>
  );
}

function SymbolPreview({ code }: { code: string }) {
  const mock = mockSymbols.find(x => x.code === code);
  if (!mock) return <p className="text-fgdim">Symbol not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Symbol">
        <Kv k="Code" v={mock.code} />
        <Kv k="Description" v={mock.description} />
        <Kv k="Group" v={mock.group} />
        <Kv k="Status" v={mock.status} />
        <Kv k="Health" v={mock.health} />
      </Section>
      <Section title="Spec">
        <Kv k="Pip Size" v={mock.pipSize} />
        <Kv k="Contract Size" v={mock.contractSize} />
        <Kv k="Digits" v={mock.digits} />
        <Kv k="Tenants Mapped" v={mock.tenantsMapped} />
      </Section>
    </div>
  );
}

function TicketPreview({ id }: { id: string }) {
  const { data } = useApi<SupportTicket>(`/api/tickets/${id}`);
  const mock = mockTickets.find(x => x.id === id);
  const t = data ?? mock;
  if (!t) return <p className="text-fgdim">Ticket not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Ticket">
        <Kv k="ID" v={t.id} />
        <Kv k="Tenant" v={data?.tenant?.name ?? (mock as typeof mock)?.broker ?? t.tenantId} />
        <Kv k="Category" v={t.category} />
        <Kv k="Module" v={t.module} />
        <Kv k="Priority" v={t.priority} />
        <Kv k="SLA" v={<Badge tone={t.sla === "BREACHED" ? "bad" : t.sla === "DUE_SOON" ? "warn" : "good"}>{t.sla.replace("_"," ")}</Badge>} />
        <Kv k="Status" v={t.status.replace("_"," ")} />
        <Kv k="Assignee" v={t.assignee ?? "—"} />
      </Section>
    </div>
  );
}

function IncidentPreview({ id }: { id: string }) {
  const mock = mockIncidents.find(x => x.id === id);
  if (!mock) return <p className="text-fgdim">Incident not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Incident">
        <Kv k="ID" v={mock.id} />
        <Kv k="Title" v={mock.title} />
        <Kv k="Service" v={mock.service} />
        <Kv k="Severity" v={<Badge tone={mock.severity === "SEV1" ? "bad" : mock.severity === "SEV2" ? "warn" : "info"}>{mock.severity}</Badge>} />
        <Kv k="Status" v={mock.status} />
        <Kv k="Started" v={mock.startedAt} />
        <Kv k="Tenants Impacted" v={mock.tenantsImpacted} />
      </Section>
    </div>
  );
}

/* ─── Shared helpers ─── */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded border border-line bg-ink-800">
      <div className="border-b border-line px-3 py-1.5 text-2xs uppercase tracking-widest text-fgdim">{title}</div>
      <div className="space-y-1 p-3 text-xs">{children}</div>
    </div>
  );
}
function Kv({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab text-right">{v}</span>
    </div>
  );
}

function lifecycleTone(s: string): "good" | "warn" | "bad" | "info" {
  if (s === "LIVE" || s === "READY") return "good";
  if (s === "RESTRICTED" || s === "SUSPENDED" || s === "EXPIRED") return "bad";
  if (s === "ONBOARDING" || s === "PROVISIONING" || s === "QA_REVIEW" || s === "CONFIG_PENDING") return "warn";
  return "info";
}
function paymentTone(s: string): "good" | "warn" | "bad" {
  if (s === "PAID") return "good";
  if (s === "DUE_SOON" || s === "GRACE") return "warn";
  return "bad";
}
function securityTone(s: string): "good" | "warn" | "bad" {
  if (s === "SAFE") return "good";
  if (s === "GUARDED" || s === "ELEVATED") return "warn";
  return "bad";
}
function serviceTone(s: string): "good" | "warn" | "bad" {
  if (s === "RUNNING") return "good";
  if (s === "DEGRADED" || s === "FAILOVER_ACTIVE") return "warn";
  return "bad";
}
