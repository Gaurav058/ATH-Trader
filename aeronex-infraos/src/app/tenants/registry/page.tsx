"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { useShell } from "@/components/shell/shell-context";
import type { BrokerTenant } from "@/types";
import { Plus, Filter, Download, Settings2, Trash2 } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { toBrokerTenant } from "@/lib/adapters";
import type { Tenant as ApiTenant } from "@/lib/api-types";
import { NewTenantDialog } from "@/components/dialogs/new-tenant-dialog";
import { TenantSettingsDialog } from "@/components/dialogs/tenant-settings-dialog";
import { DeleteTenantDialog } from "@/components/dialogs/delete-tenant-dialog";


const LIFECYCLES = ["ALL","LIVE","ONBOARDING","PROVISIONING","QA_REVIEW","RESTRICTED","SUSPENDED","ARCHIVED"];

export default function Page() {
  const { openEntity } = useShell();
  const [q, setQ] = React.useState("");
  const [life, setLife] = React.useState("ALL");

  const [newOpen, setNewOpen] = React.useState(false);
  const [settingsTenant, setSettingsTenant] = React.useState<BrokerTenant | null>(null);
  const [deleteTenant, setDeleteTenant] = React.useState<BrokerTenant | null>(null);
  const [bump, setBump] = React.useState(0);
  const { data, loading, error } = useApi<ApiTenant[]>(`/api/tenants?_=${bump}`);
  const tenants: BrokerTenant[] = data ? data.map(toBrokerTenant) : [];

  const rows = tenants.filter((t) =>
    (life === "ALL" || t.lifecycle === life) &&
    (q === "" ||
      [t.id, t.name, t.legalEntity, t.region, t.primaryDomain, t.owner]
        .some((f) => f.toLowerCase().includes(q.toLowerCase())))
  );

  const columns: Column<BrokerTenant>[] = [
    { key: "id",        header: "Broker",    render: (t) => (
        <div className="leading-tight">
          <div className="font-medium">{t.name}</div>
          <div className="text-2xs text-fgdim">{t.id} · {t.legalEntity}</div>
        </div>
      ) },
    { key: "region",    header: "Region",    render: (t) => <span>{t.region}</span> },
    { key: "domain",    header: "Domain",    render: (t) => <span className="mono-tab text-2xs">{t.primaryDomain}</span> },
    { key: "lifecycle", header: "Lifecycle", render: (t) => <Badge tone={lifecycleTone(t.lifecycle)}>{t.lifecycle}</Badge> },
    { key: "launch",    header: "Launch",    render: (t) => <span className="text-2xs">{t.launch}</span> },
    { key: "env",       header: "Env",       render: (t) => <Badge tone={t.environment === "PROD" ? "bad" : t.environment === "STAGE" ? "warn" : "info"}>{t.environment}</Badge> },
    { key: "plan",      header: "Plan",      render: (t) => <span className="text-2xs">{t.plan}</span> },
    { key: "payment",   header: "Payment",   render: (t) => <Badge tone={paymentTone(t.payment)}>{t.payment.replace("_"," ")}</Badge> },
    { key: "outstanding", header: "Outstanding", align: "right", render: (t) => <span className="mono-tab">${t.outstanding.toLocaleString()}</span> },
    { key: "compliance", header: "Compliance", render: (t) => <Badge tone={t.compliance === "CONFIGURED" ? "good" : t.compliance === "AT_RISK" || t.compliance === "ESCALATED" ? "bad" : "warn"}>{t.compliance.replace("_"," ")}</Badge> },
    { key: "security",  header: "Security",  render: (t) => <Badge tone={t.security === "SAFE" ? "good" : t.security === "GUARDED" || t.security === "ELEVATED" ? "warn" : "bad"}>{t.security.replace("_"," ")}</Badge> },
    { key: "alerts",    header: "Crit",      align: "right", render: (t) => t.criticalAlerts > 0 ? <Badge tone="bad">{t.criticalAlerts}</Badge> : <span className="text-2xs text-fgdim">—</span> },
    { key: "feed",      header: "Feed",      render: (t) => <Badge tone={t.feed === "RUNNING" ? "good" : t.feed === "DEGRADED" || t.feed === "FAILOVER_ACTIVE" ? "warn" : "bad"}>{t.feed.replace("_"," ")}</Badge> },
    { key: "wl",        header: "White Label", render: (t) => <span className="text-2xs">{t.whiteLabel}</span> },
    { key: "owner",     header: "Owner",     render: (t) => <span className="text-2xs">{t.owner}</span> },
    { key: "last",      header: "Last Activity", render: (t) => <span className="mono-tab text-2xs text-fgdim">{t.lastActivity}</span> },
    { key: "actions", header: "", align: "right", render: (t) => (
      <div className="flex items-center justify-end gap-0.5">
        <button
          onClick={(e) => { e.stopPropagation(); setSettingsTenant(t); }}
          className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors"
          title="Tenant Settings"
        >
          <Settings2 className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); setDeleteTenant(t); }}
          className="rounded p-1 text-fgdim hover:bg-bad/10 hover:text-bad transition-colors"
          title="Delete tenant (requires super-admin confirmation)"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    ) },
  ];

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Tenants","Broker Registry"]}
        title="Broker Registry"
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => window.print()}><Download className="mr-1 h-3 w-3" /> Export</Button>
            <Button size="sm" variant="brand" onClick={() => setNewOpen(true)}><Plus className="mr-1 h-3 w-3" /> New Tenant</Button>
          </div>
        }
      />

      <Card>
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input placeholder="Search by name, ID, domain, owner…" value={q} onChange={(e) => setQ(e.target.value)} className="w-[320px]" />
            <div className="flex items-center gap-1 text-2xs text-fgdim"><Filter className="h-3 w-3" /> Lifecycle</div>
            <div className="flex gap-1">
              {LIFECYCLES.map((l) => (
                <button key={l} onClick={() => setLife(l)}
                  className={`rounded border px-2 py-0.5 text-2xs ${life === l ? "border-brand-500/40 bg-brand-500/10 text-brand-300" : "border-line bg-ink-800 text-fgdim hover:text-fg"}`}>
                  {l}
                </button>
              ))}
            </div>
            <div className="ml-auto text-2xs text-fgdim">
              {loading && <span className="mr-2 text-brand-300">loading…</span>}
              {error && <span className="mr-2 text-bad">API {error.status}</span>}
              {rows.length} of {tenants.length} tenants
            </div>
          </div>

          <DataGrid
            rows={rows}
            columns={columns}
            onRowClick={(t) => openEntity({ kind: "tenant", id: t.id })}
            onRowDoubleClick={(t) => { window.location.href = `/tenants/${t.id}`; }}
          />
          <div className="text-2xs text-fgdim">Single-click a row for context preview · double-click for full tenant workspace.</div>
        </CardBody>
      </Card>

      <NewTenantDialog open={newOpen} onClose={() => setNewOpen(false)} onCreated={() => setBump(b => b + 1)} />
      <TenantSettingsDialog
        open={!!settingsTenant}
        onClose={() => setSettingsTenant(null)}
        tenant={settingsTenant}
        onUpdated={() => setBump(b => b + 1)}
      />
      <DeleteTenantDialog
        open={!!deleteTenant}
        onClose={() => setDeleteTenant(null)}
        tenant={deleteTenant}
        onRequested={() => setBump(b => b + 1)}
      />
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
