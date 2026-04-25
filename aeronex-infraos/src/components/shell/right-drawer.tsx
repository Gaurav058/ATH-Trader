"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useShell } from "./shell-context";
import { X, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApi } from "@/lib/use-api";
import type { Tenant, FeedProvider, SupportTicket, LiquidityProvider } from "@/lib/api-types";

type ApiSymbol = {
  code: string; description: string; group: string; status?: string;
  pipSize: number; contractSize: number; digits: number;
  tenantsMapped?: number; health?: string;
};

type ApiIncident = {
  id: string; title: string; service: string;
  severity: string; status: string; startedAt: string; tenantsImpacted?: number;
};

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

function TenantPreview({ id }: { id: string }) {
  const { data, loading } = useApi<Tenant>(`/api/tenants/${id}`);
  if (loading) return <p className="text-fgdim">Loading…</p>;
  if (!data) return <p className="text-fgdim">Tenant not found.</p>;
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
        <Kv k="Payment" v={<Badge tone={paymentTone(data.payment)}>{data.payment.replace("_", " ")}</Badge>} />
        <Kv k="White Label" v={data.whiteLabel} />
      </Section>
      <Section title="Risk">
        <Kv k="Compliance" v={data.compliance} />
        <Kv k="Security" v={<Badge tone={securityTone(data.security)}>{data.security.replace("_", " ")}</Badge>} />
      </Section>
      {data.feedBindings && data.feedBindings.length > 0 && (
        <Section title="Feed Bindings">
          {data.feedBindings.map((b) => (
            <Kv key={b.id} k={b.provider?.name ?? b.providerId} v={<Badge tone="info">{b.override ?? "default"}</Badge>} />
          ))}
        </Section>
      )}
      {data.lpBindings && data.lpBindings.length > 0 && (
        <Section title="LP Bindings">
          {data.lpBindings.map((b) => (
            <Kv key={b.id} k={b.lp?.name ?? b.lpId} v={<Badge tone="info">{b.routePolicy}</Badge>} />
          ))}
        </Section>
      )}
    </div>
  );
}

function FeedPreview({ id }: { id: string }) {
  const { data, loading } = useApi<FeedProvider>(`/api/feed-providers/${id}`);
  if (loading) return <p className="text-fgdim">Loading…</p>;
  if (!data) return <p className="text-fgdim">Feed provider not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Feed Provider">
        <Kv k="Name" v={data.name} />
        <Kv k="Mode" v={data.mode} />
        <Kv k="State" v={<Badge tone={serviceTone(data.state)}>{data.state.replace("_", " ")}</Badge>} />
      </Section>
      <Section title="Performance">
        <Kv k="Latency" v={`${data.latencyMs} ms`} />
        <Kv k="Uptime (30d)" v={`${data.uptimePct}%`} />
        <Kv k="Tick Delay" v={`${data.tickDelayMs} ms`} />
        <Kv k="Quality Score" v={data.qualityScore} />
      </Section>
      <Section title="Scope">
        <Kv k="Symbols" v={data.symbols} />
      </Section>
    </div>
  );
}

function LPPreview({ id }: { id: string }) {
  const { data, loading } = useApi<LiquidityProvider>(`/api/lps/${id}`);
  if (loading) return <p className="text-fgdim">Loading…</p>;
  if (!data) return <p className="text-fgdim">LP not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Liquidity Provider">
        <Kv k="Name" v={data.name} />
        <Kv k="Region" v={data.region} />
        <Kv k="Bridge" v={data.bridge} />
        <Kv k="State" v={<Badge tone={serviceTone(data.state)}>{data.state.replace("_", " ")}</Badge>} />
      </Section>
    </div>
  );
}

function SymbolPreview({ code }: { code: string }) {
  const { data, loading } = useApi<ApiSymbol>(`/api/symbols/${code}`);
  if (loading) return <p className="text-fgdim">Loading…</p>;
  if (!data) return <p className="text-fgdim">Symbol not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Symbol">
        <Kv k="Code" v={data.code} />
        <Kv k="Description" v={data.description} />
        <Kv k="Group" v={data.group} />
        {data.status && <Kv k="Status" v={data.status} />}
        {data.health && <Kv k="Health" v={data.health} />}
      </Section>
      <Section title="Spec">
        <Kv k="Pip Size" v={data.pipSize} />
        <Kv k="Contract Size" v={data.contractSize} />
        <Kv k="Digits" v={data.digits} />
        {data.tenantsMapped !== undefined && <Kv k="Tenants Mapped" v={data.tenantsMapped} />}
      </Section>
    </div>
  );
}

function TicketPreview({ id }: { id: string }) {
  const { data, loading } = useApi<SupportTicket>(`/api/tickets/${id}`);
  if (loading) return <p className="text-fgdim">Loading…</p>;
  if (!data) return <p className="text-fgdim">Ticket not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Ticket">
        <Kv k="ID" v={data.id} />
        <Kv k="Tenant" v={data.tenant?.name ?? data.tenantId} />
        <Kv k="Category" v={data.category} />
        <Kv k="Module" v={data.module} />
        <Kv k="Priority" v={data.priority} />
        <Kv k="SLA" v={<Badge tone={data.sla === "BREACHED" ? "bad" : data.sla === "DUE_SOON" ? "warn" : "good"}>{data.sla.replace("_", " ")}</Badge>} />
        <Kv k="Status" v={data.status.replace("_", " ")} />
        <Kv k="Assignee" v={data.assignee ?? "—"} />
      </Section>
    </div>
  );
}

function IncidentPreview({ id }: { id: string }) {
  const { data, loading } = useApi<ApiIncident>(`/api/incidents/${id}`);
  if (loading) return <p className="text-fgdim">Loading…</p>;
  if (!data) return <p className="text-fgdim">Incident not found.</p>;
  return (
    <div className="space-y-3">
      <Section title="Incident">
        <Kv k="ID" v={data.id} />
        <Kv k="Title" v={data.title} />
        <Kv k="Service" v={data.service} />
        <Kv k="Severity" v={<Badge tone={data.severity === "SEV1" ? "bad" : data.severity === "SEV2" ? "warn" : "info"}>{data.severity}</Badge>} />
        <Kv k="Status" v={data.status} />
        <Kv k="Started" v={data.startedAt} />
        {data.tenantsImpacted !== undefined && <Kv k="Tenants Impacted" v={data.tenantsImpacted} />}
      </Section>
    </div>
  );
}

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
  if (s === "LIVE") return "good";
  if (s === "SUSPENDED" || s === "ARCHIVED") return "bad";
  if (s === "RESTRICTED") return "warn";
  return "info";
}
function paymentTone(s: string): "good" | "warn" | "bad" | "info" {
  if (s === "PAID" || s === "CURRENT") return "good";
  if (s === "OVERDUE") return "bad";
  if (s === "DUE_SOON") return "warn";
  return "info";
}
function securityTone(s: string): "good" | "warn" | "bad" | "info" {
  if (s === "SAFE") return "good";
  if (s === "HIGH_RISK" || s === "CRITICAL") return "bad";
  if (s === "GUARDED" || s === "ELEVATED") return "warn";
  return "info";
}
function serviceTone(s: string): "good" | "warn" | "bad" | "info" {
  if (s === "RUNNING") return "good";
  if (s === "DEGRADED" || s === "FAILOVER_ACTIVE") return "warn";
  if (s === "DOWN" || s === "STOPPED") return "bad";
  return "info";
}
