"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid } from "@/components/data/data-grid";
import { useApi } from "@/lib/use-api";
import { apiPatch, apiDelete, ApiError } from "@/lib/api-client";
import { toInvoice, toAudit } from "@/lib/adapters";
import type { Tenant as ApiTenant, Invoice as ApiInvoice, AuditEntry as ApiAudit } from "@/lib/api-types";
import { BindFeedDialog } from "@/components/dialogs/bind-feed-dialog";
import { BindLPDialog } from "@/components/dialogs/bind-lp-dialog";

type Props = unknown;
export default function Page(_: Props) {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [bump, setBump] = React.useState(0);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [bindFeedOpen, setBindFeedOpen] = React.useState(false);
  const [bindLpOpen, setBindLpOpen] = React.useState(false);
  const [editingLp, setEditingLp] = React.useState<{ lpId: string; policy: string } | null>(null);

  const { data: tenant, loading, error } = useApi<ApiTenant>(`/api/tenants/${id}?_=${bump}`);
  const { data: invoices } = useApi<ApiInvoice[]>(`/api/invoices`, { tenantId: id });
  const { data: audit }    = useApi<ApiAudit[]>(`/api/audit?limit=50&_=${bump}`, { tenantId: id });

  async function patch(body: Record<string, string>) {
    setErr(null); setBusy(Object.keys(body)[0]);
    try {
      await apiPatch(`/api/tenants/${id}`, body);
      setBump((b) => b + 1);
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Update failed");
    } finally { setBusy(null); }
  }

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Tenants", "Broker Registry", id]}
        title={tenant?.name ?? id}
        actions={<Badge tone="info">{id}</Badge>}
      />

      {loading && <div className="text-xs text-fgdim">Loading tenant…</div>}

      {error && !loading && (
        <Card>
          <CardBody className="py-8 text-center">
            <div className="text-sm font-medium text-bad">
              {error.status === 404 ? "Tenant Not Found" : `API Error ${error.status}`}
            </div>
            <div className="mt-1 text-xs text-fgdim">
              {error.status === 404
                ? `No tenant with ID "${id}" exists. It may have been archived or the ID is incorrect.`
                : error.message || "Failed to load tenant details. Please try again."}
            </div>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => window.history.back()}>
              Back to Registry
            </Button>
          </CardBody>
        </Card>
      )}

      {tenant && (
        <>
          {/* Summary strip */}
          <Card>
            <CardBody>
              <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-5">
                <Kv k="Lifecycle" v={<Badge tone={tenant.lifecycle === "LIVE" ? "good" : tenant.lifecycle === "SUSPENDED" || tenant.lifecycle === "RESTRICTED" ? "bad" : "warn"}>{tenant.lifecycle}</Badge>} />
                <Kv k="Plan" v={tenant.plan} />
                <Kv k="Payment" v={<Badge tone={tenant.payment === "PAID" ? "good" : tenant.payment === "OVERDUE" || tenant.payment === "SUSPENDED_BILLING" ? "bad" : "warn"}>{tenant.payment.replace("_"," ")}</Badge>} />
                <Kv k="Compliance" v={<Badge tone={tenant.compliance === "CONFIGURED" ? "good" : tenant.compliance === "ESCALATED" || tenant.compliance === "AT_RISK" ? "bad" : "warn"}>{tenant.compliance.replace("_"," ")}</Badge>} />
                <Kv k="Security" v={<Badge tone={tenant.security === "SAFE" ? "good" : tenant.security === "HIGH_RISK" ? "bad" : "warn"}>{tenant.security}</Badge>} />
                <Kv k="Environment" v={<Badge tone={tenant.environment === "PROD" ? "bad" : "warn"}>{tenant.environment}</Badge>} />
                <Kv k="Region" v={tenant.region} />
                <Kv k="Legal" v={tenant.legalEntity ?? "—"} />
                <Kv k="Domain" v={tenant.primaryDomain ?? "—"} />
                <Kv k="White Label" v={tenant.whiteLabel} />
              </div>
            </CardBody>
          </Card>

          {/* Lifecycle controls */}
          <Card>
            <CardHeader title="Lifecycle Controls" />
            <CardBody className="space-y-2">
              {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
              <div className="flex flex-wrap gap-2">
                <Action label="Set Live"       onClick={() => patch({ lifecycle: "LIVE" })}       busy={busy === "lifecycle"} />
                <Action label="Restrict"       onClick={() => patch({ lifecycle: "RESTRICTED" })} busy={busy === "lifecycle"} tone="warn" />
                <Action label="Suspend"        onClick={() => patch({ lifecycle: "SUSPENDED" })}  busy={busy === "lifecycle"} tone="bad" />
                <div className="mx-1 h-5 w-px bg-line" />
                <Action label="Mark Paid"      onClick={() => patch({ payment: "PAID" })}         busy={busy === "payment"} />
                <Action label="Mark Overdue"   onClick={() => patch({ payment: "OVERDUE" })}      busy={busy === "payment"} tone="bad" />
                <div className="mx-1 h-5 w-px bg-line" />
                <Action label="Security SAFE"  onClick={() => patch({ security: "SAFE" })}        busy={busy === "security"} />
                <Action label="Security HIGH"  onClick={() => patch({ security: "HIGH_RISK" })}   busy={busy === "security"} tone="bad" />
              </div>
              <div className="text-2xs text-fgdim">All transitions are audited. Destructive changes (Suspend / Restrict) log at CRIT severity.</div>
            </CardBody>
          </Card>

          {/* Feed bindings */}
          <Card>
            <CardHeader title="Feed Bindings" right={
              <Button size="sm" variant="brand" onClick={() => setBindFeedOpen(true)}>Bind Feed</Button>
            } />
            <CardBody>
              {tenant.feedBindings && tenant.feedBindings.length > 0 ? (
                <DataGrid
                  rows={tenant.feedBindings}
                  columns={[
                    { key: "providerId", header: "Provider ID", render: (b) => <span className="mono-tab">{b.providerId}</span> },
                    { key: "name",       header: "Name",        render: (b) => b.provider.name },
                    { key: "mode",       header: "Mode",        render: (b) => <Badge tone={b.provider.mode === "PRIMARY" ? "good" : "info"}>{b.provider.mode}</Badge> },
                    { key: "state",      header: "State",       render: (b) => <Badge tone={b.provider.state === "RUNNING" ? "good" : "warn"}>{b.provider.state}</Badge> },
                    { key: "override",   header: "Override",    render: (b) => b.override ?? "—" },
                    { key: "actions",    header: "", align: "right", render: (b) => (
                      <button className="rounded border border-bad/40 bg-bad/10 px-2 py-0.5 text-2xs text-bad hover:bg-bad/20"
                        onClick={async () => {
                          try { await apiDelete(`/api/tenants/${id}/feed-bindings/${b.providerId}`); setBump((x) => x + 1); }
                          catch (e) { setErr(e instanceof ApiError ? e.message : "Unbind failed"); }
                        }}>Unbind</button>
                    ) },
                  ]}
                />
              ) : <div className="p-3 text-xs text-fgdim">No feed providers bound.</div>}
            </CardBody>
          </Card>

          {/* LP bindings */}
          <Card>
            <CardHeader title="Liquidity Provider Bindings" right={
              <Button size="sm" variant="brand" onClick={() => setBindLpOpen(true)}>Bind LP</Button>
            } />
            <CardBody>
              {tenant.lpBindings && tenant.lpBindings.length > 0 ? (
                <DataGrid
                  rows={tenant.lpBindings}
                  columns={[
                    { key: "lpId",        header: "LP ID",        render: (b) => <span className="mono-tab">{b.lpId}</span> },
                    { key: "name",        header: "Name",         render: (b) => b.lp.name },
                    { key: "bridge",      header: "Bridge",       render: (b) => <Badge tone="info">{b.lp.bridge}</Badge> },
                    { key: "state",       header: "State",        render: (b) => <Badge tone={b.lp.state === "RUNNING" ? "good" : "warn"}>{b.lp.state}</Badge> },
                    { key: "routePolicy", header: "Route Policy", render: (b) => b.routePolicy },
                    { key: "actions",     header: "", align: "right", render: (b) => (
                      <div className="flex justify-end gap-1">
                        <button className="rounded border border-line px-2 py-0.5 text-2xs text-fgdim hover:bg-ink-700"
                          onClick={() => setEditingLp({ lpId: b.lpId, policy: b.routePolicy })}>Policy</button>
                        <button className="rounded border border-bad/40 bg-bad/10 px-2 py-0.5 text-2xs text-bad hover:bg-bad/20"
                          onClick={async () => {
                            try { await apiDelete(`/api/tenants/${id}/lp-bindings/${b.lpId}`); setBump((x) => x + 1); }
                            catch (e) { setErr(e instanceof ApiError ? e.message : "Unbind failed"); }
                          }}>Unbind</button>
                      </div>
                    ) },
                  ]}
                />
              ) : <div className="p-3 text-xs text-fgdim">No liquidity providers bound.</div>}
            </CardBody>
          </Card>

          {/* Invoices */}
          <Card>
            <CardHeader title="Invoices" />
            <CardBody>
              {invoices && invoices.length > 0 ? (
                <DataGrid
                  rows={invoices.map(toInvoice)}
                  columns={[
                    { key: "id",      header: "Invoice", render: (i) => <span className="mono-tab">{i.id}</span> },
                    { key: "period",  header: "Period",  render: (i) => <span className="mono-tab">{i.period}</span> },
                    { key: "amount",  header: "Amount",  align: "right", render: (i) => <span className="mono-tab">${i.amount.toLocaleString()}</span> },
                    { key: "payment", header: "Status",  render: (i) => <Badge tone={i.payment === "PAID" ? "good" : i.payment === "OVERDUE" ? "bad" : "warn"}>{i.payment.replace("_"," ")}</Badge> },
                    { key: "due",     header: "Due",     render: (i) => <span className="mono-tab text-2xs">{i.dueAt}</span> },
                  ]}
                />
              ) : <div className="p-3 text-xs text-fgdim">No invoices.</div>}
            </CardBody>
          </Card>

          {/* Audit */}
          <Card>
            <CardHeader title="Recent Audit" />
            <CardBody>
              {audit && audit.length > 0 ? (
                <DataGrid
                  rows={audit.map(toAudit)}
                  columns={[
                    { key: "at",       header: "When",     render: (a) => <span className="mono-tab text-2xs">{a.at}</span> },
                    { key: "actor",    header: "Actor",    render: (a) => <div><div>{a.actor}</div><div className="text-2xs text-fgdim">{a.role}</div></div> },
                    { key: "action",   header: "Action",   render: (a) => a.action },
                    { key: "target",   header: "Target",   render: (a) => <span className="mono-tab">{a.target}</span> },
                    { key: "severity", header: "Severity", render: (a) => <Badge tone={a.severity === "CRIT" ? "bad" : a.severity === "WARN" ? "warn" : "info"}>{a.severity}</Badge> },
                  ]}
                />
              ) : <div className="p-3 text-xs text-fgdim">No audit entries for this tenant.</div>}
            </CardBody>
          </Card>
        </>
      )}

      <BindFeedDialog
        open={bindFeedOpen}
        onClose={() => setBindFeedOpen(false)}
        onBound={() => setBump((b) => b + 1)}
        tenantId={id}
      />
      <BindLPDialog
        open={bindLpOpen}
        onClose={() => setBindLpOpen(false)}
        onBound={() => setBump((b) => b + 1)}
        tenantId={id}
      />
      {editingLp && (
        <BindLPDialog
          open={!!editingLp}
          onClose={() => setEditingLp(null)}
          onBound={() => setBump((b) => b + 1)}
          tenantId={id}
          initialLpId={editingLp.lpId}
          initialPolicy={editingLp.policy}
        />
      )}
    </div>
  );
}

function Kv({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <div className="text-2xs uppercase tracking-wide text-fgdim">{k}</div>
      <div className="mt-0.5 text-xs text-fg">{v}</div>
    </div>
  );
}

function Action({ label, onClick, busy, tone }: { label: string; onClick: () => void; busy?: boolean; tone?: "warn" | "bad" }) {
  return (
    <Button size="sm" variant={tone === "bad" ? "outline" : tone === "warn" ? "outline" : "outline"}
      className={tone === "bad" ? "border-bad/40 text-bad hover:bg-bad/10" : tone === "warn" ? "border-warn/40 text-warn hover:bg-warn/10" : ""}
      onClick={onClick} disabled={busy}>
      {busy ? "…" : label}
    </Button>
  );
}
