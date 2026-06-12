"use client";
import * as React from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid } from "@/components/data/data-grid";
import { useApi } from "@/lib/use-api";
import { apiPatch, apiPost, apiDelete, ApiError } from "@/lib/api-client";
import { toInvoice, toAudit } from "@/lib/adapters";
import type { Tenant as ApiTenant, Invoice as ApiInvoice, AuditEntry as ApiAudit } from "@/lib/api-types";
import { BindFeedDialog } from "@/components/dialogs/bind-feed-dialog";
import { BindLPDialog } from "@/components/dialogs/bind-lp-dialog";

type Payment = {
  id: string;
  amount: string;
  currency: string;
  method: "BANK_TRANSFER" | "WIRE" | "CARD" | "CRYPTO" | "CASH" | "OTHER";
  reference: string | null;
  uploadedById: string | null;
  uploadedAt: string;
  periodStart: string;
  periodEnd: string;
  notes: string | null;
};
type PaymentsResp = { tenant: { id: string; name: string; billingCycle: string }; payments: Payment[] };

export default function Page() {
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
  const { data: paymentData } = useApi<PaymentsResp>(`/api/tenants/${id}/payments?_=${bump}`);
  const payments = paymentData?.payments ?? [];

  // ── Payment-capture form state ──────────────────────────
  const todayIso = new Date().toISOString().slice(0, 10);
  const [payAmount, setPayAmount]       = React.useState("");
  const [payCurrency, setPayCurrency]   = React.useState("USD");
  const [payMethod, setPayMethod]       = React.useState<Payment["method"]>("BANK_TRANSFER");
  const [payReference, setPayReference] = React.useState("");
  const [payStart, setPayStart]         = React.useState(todayIso);
  const [payEnd, setPayEnd]             = React.useState("");
  const [payNotes, setPayNotes]         = React.useState("");
  const [payBusy, setPayBusy]           = React.useState(false);
  const [payErr, setPayErr]             = React.useState<string | null>(null);
  const [payOk, setPayOk]               = React.useState<string | null>(null);

  async function recordPayment() {
    setPayErr(null); setPayOk(null);
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) { setPayErr("Amount must be a positive number"); return; }
    if (!payStart || !payEnd) { setPayErr("Period start and end are required"); return; }
    if (new Date(payEnd) <= new Date(payStart)) { setPayErr("Period end must be after start"); return; }
    setPayBusy(true);
    try {
      await apiPost(`/api/tenants/${id}/payments`, {
        amount: amt,
        currency: payCurrency.toUpperCase(),
        method: payMethod,
        reference: payReference.trim() || undefined,
        periodStart: new Date(payStart).toISOString(),
        periodEnd: new Date(payEnd).toISOString(),
        notes: payNotes.trim() || undefined,
      });
      setPayOk("Payment recorded");
      setPayAmount(""); setPayReference(""); setPayNotes(""); setPayEnd("");
      setBump((b) => b + 1);
    } catch (e) {
      setPayErr(e instanceof ApiError ? e.message : "Record-payment failed");
    } finally { setPayBusy(false); }
  }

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

          {/* Branding — logo + display name + primary colour + preset.
              Phase 5D: per-tenant white-label config. Backend already
              exists (POST /api/config/branding, snapshots a version row
              on every save). InfraOS edits any tenant via X-Tenant-Id
              header passed through apiPost/apiGet({ tenantId }). */}
          <BrandingCard tenantId={id} />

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

          {/* Payments (R4) */}
          <Card>
            <CardHeader
              title="Payments"
              subtitle="Operator-recorded payments — used by the renewal-draft cron"
            />
            <CardBody className="space-y-3">
              {payErr && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{payErr}</div>}
              {payOk  && <div className="rounded border border-good/40 bg-good/10 px-2 py-1.5 text-xs text-good">{payOk}</div>}

              {/* Add payment */}
              <div className="rounded border border-line bg-ink-900 p-3">
                <div className="mb-2 text-2xs uppercase text-fgdim">Record a payment</div>
                <div className="grid grid-cols-12 gap-2 text-xs">
                  <div className="col-span-2">
                    <label className="text-2xs text-fgdim">Amount</label>
                    <input value={payAmount} onChange={(e) => setPayAmount(e.target.value)}
                      inputMode="decimal" placeholder="2500.00"
                      className="mt-0.5 w-full rounded border border-line bg-ink-800 p-1 mono-tab" />
                  </div>
                  <div className="col-span-1">
                    <label className="text-2xs text-fgdim">Cur.</label>
                    <input value={payCurrency} onChange={(e) => setPayCurrency(e.target.value.toUpperCase().slice(0, 3))}
                      maxLength={3}
                      className="mt-0.5 w-full rounded border border-line bg-ink-800 p-1 mono-tab uppercase" />
                  </div>
                  <div className="col-span-2">
                    <label className="text-2xs text-fgdim">Method</label>
                    <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as Payment["method"])}
                      className="mt-0.5 w-full rounded border border-line bg-ink-800 p-1">
                      <option value="BANK_TRANSFER">Bank transfer</option>
                      <option value="WIRE">Wire</option>
                      <option value="CARD">Card</option>
                      <option value="CRYPTO">Crypto</option>
                      <option value="CASH">Cash</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div className="col-span-3">
                    <label className="text-2xs text-fgdim">Reference</label>
                    <input value={payReference} onChange={(e) => setPayReference(e.target.value)}
                      placeholder="bank txn / inv number"
                      className="mt-0.5 w-full rounded border border-line bg-ink-800 p-1" />
                  </div>
                  <div className="col-span-2">
                    <label className="text-2xs text-fgdim">Period start</label>
                    <input type="date" value={payStart} onChange={(e) => setPayStart(e.target.value)}
                      className="mt-0.5 w-full rounded border border-line bg-ink-800 p-1" />
                  </div>
                  <div className="col-span-2">
                    <label className="text-2xs text-fgdim">Period end</label>
                    <input type="date" value={payEnd} onChange={(e) => setPayEnd(e.target.value)}
                      className="mt-0.5 w-full rounded border border-line bg-ink-800 p-1" />
                  </div>
                  <div className="col-span-10">
                    <label className="text-2xs text-fgdim">Notes</label>
                    <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="Optional — visible only to InfraOS"
                      className="mt-0.5 w-full rounded border border-line bg-ink-800 p-1" />
                  </div>
                  <div className="col-span-2 flex items-end">
                    <Button variant="brand" onClick={recordPayment} disabled={payBusy}>{payBusy ? "…" : "Record payment"}</Button>
                  </div>
                </div>
              </div>

              {/* History */}
              {payments.length === 0 ? (
                <div className="p-3 text-xs text-fgdim">No payments recorded.</div>
              ) : (
                <DataGrid
                  rows={payments}
                  columns={[
                    { key: "uploadedAt",  header: "Recorded",     render: (p) => <span className="mono-tab text-2xs">{new Date(p.uploadedAt).toLocaleString()}</span> },
                    { key: "amount",      header: "Amount",       align: "right", render: (p) => <span className="mono-tab">{p.currency} {Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span> },
                    { key: "method",      header: "Method",       render: (p) => <Badge tone="info">{p.method.replace("_", " ")}</Badge> },
                    { key: "reference",   header: "Reference",    render: (p) => <span className="mono-tab text-2xs">{p.reference ?? "—"}</span> },
                    { key: "period",      header: "Covers",       render: (p) => <span className="mono-tab text-2xs">{new Date(p.periodStart).toISOString().slice(0,10)} → {new Date(p.periodEnd).toISOString().slice(0,10)}</span> },
                    { key: "notes",       header: "Notes",        render: (p) => <span className="text-2xs text-fgdim">{p.notes ?? "—"}</span> },
                  ]}
                />
              )}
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

// ─── Branding card ────────────────────────────────────────────────────────
// Phase 5D — per-tenant logo + display name + primary colour configuration.
// Targets:
//   • Broker portal login page + header logo
//   • Client portal login page + chrome logo
//   • Mobile app (via /api/config/branding GET on the client login realm)
//
// Backend endpoints (already shipped):
//   GET  /api/config/branding             with X-Tenant-Id header
//   POST /api/config/branding             with X-Tenant-Id header (InfraOS-only)
//   GET  /api/config/branding/versions    history (Patch 19)
//   POST /api/config/branding/revert      revert to a snapshot
//
// File upload strategy:
//   • Read selected image into a base64 data URI client-side.
//   • Backend Zod schema caps payload at 50 KB (chars). For ~37 KB binary
//     in base64 that's ~50 KB encoded — comfortably fits a typical SVG/PNG
//     logo. Larger uploads (PDF, multi-MB PNG) need a follow-up to a real
//     blob-store path (S3 / Vercel Blob) — out of scope for this round.
//
// Why one card instead of a separate page:
//   • Tenant detail already groups all config (lifecycle, bindings,
//     payments, audit). Adding one more section keeps the operator's
//     workflow in a single place. A separate /branding page would force
//     a context switch for what is usually a 30-second logo upload.

type BrandingRecord = {
  tenantId: string;
  name: string;
  subtitle: string | null;
  primary: string;
  logoUrl: string | null;
  // Phase 5E (2026-06-11) — per-portal override. Optional in the type so
  // the field is forward-compatible with an older API response that
  // pre-dates the migration.
  brokerLogoUrl?: string | null;
  faviconUrl: string | null;
  wordmark: string | null;
  domain: string | null;
  preset: "DARK" | "LIGHT";
  cssVariables: string | null;
};

// Hard cap matching the backend Zod schema (see
// aeronex-api/src/app/api/config/branding/route.ts:MAX_LOGO_BASE64_BYTES).
// 2.8 MB encoded → ~2 MB binary. Keep this and the backend in lockstep —
// the frontend pre-flight rejection here just produces a friendlier
// error than the server's "string must be ≤ 2800000 characters".
const MAX_LOGO_BASE64_BYTES = 2_800_000;
const MAX_LOGO_BINARY_BYTES = 2_000_000;

function BrandingCard({ tenantId }: { tenantId: string }) {
  const { data: branding, loading, error } = useApi<BrandingRecord>(
    `/api/config/branding`,
    { tenantId },
  );

  const [name, setName] = React.useState("");
  const [subtitle, setSubtitle] = React.useState("");
  const [primary, setPrimary] = React.useState("#3b82f6");
  const [preset, setPreset] = React.useState<"DARK" | "LIGHT">("DARK");
  const [logoDataUri, setLogoDataUri] = React.useState<string | null>(null);
  // Phase 5E (2026-06-11): broker-portal-specific logo. When set this
  // takes precedence on broker login + broker chrome only. Client portal +
  // mobile continue reading logoDataUri.
  const [brokerLogoDataUri, setBrokerLogoDataUri] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [okMsg, setOkMsg] = React.useState<string | null>(null);
  const [errMsg, setErrMsg] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const brokerFileRef = React.useRef<HTMLInputElement | null>(null);

  // Seed editor state with the current branding record the first time it
  // arrives. Subsequent re-fetches don't blow away in-progress edits.
  const hydrated = React.useRef(false);
  React.useEffect(() => {
    if (branding && !hydrated.current) {
      setName(branding.name ?? "");
      setSubtitle(branding.subtitle ?? "");
      setPrimary(branding.primary ?? "#3b82f6");
      setPreset(branding.preset ?? "DARK");
      setLogoDataUri(branding.logoUrl ?? null);
      setBrokerLogoDataUri(branding.brokerLogoUrl ?? null);
      hydrated.current = true;
    }
  }, [branding]);

  const previewLogoUrl = logoDataUri ?? branding?.logoUrl ?? null;
  const hasLogo = !!previewLogoUrl;
  const previewBrokerLogoUrl = brokerLogoDataUri ?? branding?.brokerLogoUrl ?? null;
  const hasBrokerLogo = !!previewBrokerLogoUrl;
  const isDirty =
    !!branding &&
    (
      name !== branding.name ||
      subtitle !== (branding.subtitle ?? "") ||
      primary !== branding.primary ||
      preset !== branding.preset ||
      logoDataUri !== branding.logoUrl ||
      brokerLogoDataUri !== (branding.brokerLogoUrl ?? null)
    );

  function onPickFile() {
    fileRef.current?.click();
  }
  function onPickBrokerFile() {
    brokerFileRef.current?.click();
  }

  // Shared file → data-URI reader factored so the default + broker
  // pickers stay byte-for-byte consistent. `slot` is just for the error
  // copy (so the operator sees which upload failed).
  async function readImageFile(
    file: File,
    slot: "default" | "broker",
  ): Promise<{ dataUri: string } | { error: string }> {
    if (!/^image\/(png|jpe?g|svg\+xml|webp|gif)$/i.test(file.type)) {
      return { error: `Unsupported file type: ${file.type || "unknown"}. Use PNG, JPG, SVG, WebP, or GIF.` };
    }
    if (file.size > MAX_LOGO_BINARY_BYTES) {
      return {
        error:
          `${slot === "broker" ? "Broker logo" : "Logo"} too large ` +
          `(${Math.round(file.size / 1024)} KB). Max 2 MB. ` +
          `For best portal performance keep it under ~500 KB — large logos slow first paint.`,
      };
    }
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(fr.error);
        fr.readAsDataURL(file);
      });
      if (dataUri.length > MAX_LOGO_BASE64_BYTES) {
        return {
          error:
            `Encoded size ${Math.round(dataUri.length / 1024)} KB exceeds the 2.8 MB ` +
            `data-URI limit. Compress or convert to SVG.`,
        };
      }
      return { dataUri };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Failed to read file" };
    }
  }

  async function onFileChange(ev: React.ChangeEvent<HTMLInputElement>) {
    setErrMsg(null);
    setOkMsg(null);
    const file = ev.target.files?.[0];
    if (ev.target) ev.target.value = "";
    if (!file) return;
    const result = await readImageFile(file, "default");
    if ("error" in result) setErrMsg(result.error);
    else setLogoDataUri(result.dataUri);
  }

  async function onBrokerFileChange(ev: React.ChangeEvent<HTMLInputElement>) {
    setErrMsg(null);
    setOkMsg(null);
    const file = ev.target.files?.[0];
    if (ev.target) ev.target.value = "";
    if (!file) return;
    const result = await readImageFile(file, "broker");
    if ("error" in result) setErrMsg(result.error);
    else setBrokerLogoDataUri(result.dataUri);
  }

  async function onSave() {
    setErrMsg(null);
    setOkMsg(null);
    if (!name.trim()) { setErrMsg("Display name is required"); return; }
    setBusy(true);
    try {
      // Send explicit null on cleared logo slots so the server records the
      // removal (the Zod schema treats undefined as "field omitted" but null
      // as "explicit clear"). For brokerLogoUrl we always send the current
      // editor value so a removal is persisted; the default `logoUrl` keeps
      // its historical undefined-when-unset behaviour for backwards
      // compatibility with older clients still expecting that contract.
      await apiPost(
        `/api/config/branding`,
        {
          name: name.trim(),
          subtitle: subtitle.trim() || undefined,
          primary,
          preset,
          logoUrl: logoDataUri ?? undefined,
          brokerLogoUrl: brokerLogoDataUri,
        },
        { tenantId },
      );
      setOkMsg("Branding saved. Portal logo updates within ~30 s of next page load.");
      hydrated.current = false; // re-seed from server on next refetch
    } catch (e) {
      setErrMsg(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  function onRemoveLogo() {
    setLogoDataUri(null);
    setOkMsg(null);
    setErrMsg(null);
  }
  function onRemoveBrokerLogo() {
    setBrokerLogoDataUri(null);
    setOkMsg(null);
    setErrMsg(null);
  }

  return (
    <Card>
      <CardHeader
        title="Branding & White-label"
        right={
          <a
            href={`/operations/tenant-branding/${tenantId}/history`}
            className="text-2xs text-fgdim underline hover:text-fg"
          >
            Version history
          </a>
        }
      />
      <CardBody className="space-y-3">
        {loading && <div className="text-xs text-fgdim">Loading branding…</div>}
        {error && !loading && (
          <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">
            Failed to load branding ({error.status})
          </div>
        )}

        {!loading && !error && (
          <>
            {/* Default / client / mobile logo — primary upload slot.
                When brokerLogoUrl is null this also appears on the broker
                portal as a fallback (so single-logo tenants don't have to
                upload twice). */}
            <div className="flex items-start gap-4">
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded border border-line bg-ink-800"
                aria-label="Current default logo preview"
              >
                {hasLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewLogoUrl!}
                    alt="Tenant logo"
                    className="max-h-20 max-w-20 object-contain"
                  />
                ) : (
                  <div className="text-2xs text-fgdim">No logo</div>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-xs font-semibold text-fg">
                  Default logo
                  <span className="ml-2 text-2xs font-normal text-fgdim">
                    Client portal · mobile app · broker fallback
                  </span>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif"
                  className="hidden"
                  onChange={onFileChange}
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="brand" onClick={onPickFile}>
                    {hasLogo ? "Replace logo" : "Upload logo"}
                  </Button>
                  {hasLogo && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-bad/40 text-bad hover:bg-bad/10"
                      onClick={onRemoveLogo}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <div className="text-2xs text-fgdim">
                  PNG / JPG / SVG / WebP / GIF. Up to 2 MB binary
                  (≤ 2.8 MB once base64-encoded). Recommend SVG or
                  optimised PNG &lt; 500 KB — large logos slow first
                  paint and bloat the API response.
                </div>
              </div>
            </div>

            {/* Broker portal logo (Phase 5E) — optional override.
                When set, broker login + chrome render this instead of the
                default. Useful when the broker entity brand differs from
                the consumer-facing brand. */}
            <div className="flex items-start gap-4 rounded border border-dashed border-line/60 bg-ink-900/40 p-3">
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded border border-line bg-ink-800"
                aria-label="Current broker portal logo preview"
              >
                {hasBrokerLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewBrokerLogoUrl!}
                    alt="Broker portal logo"
                    className="max-h-20 max-w-20 object-contain"
                  />
                ) : (
                  <div className="text-2xs text-fgdim">No override</div>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-xs font-semibold text-fg">
                  Broker portal logo
                  <span className="ml-2 text-2xs font-normal text-fgdim">
                    Optional override · broker terminal only
                  </span>
                </div>
                <input
                  ref={brokerFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif"
                  className="hidden"
                  onChange={onBrokerFileChange}
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="brand" onClick={onPickBrokerFile}>
                    {hasBrokerLogo ? "Replace broker logo" : "Upload broker logo"}
                  </Button>
                  {hasBrokerLogo && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-bad/40 text-bad hover:bg-bad/10"
                      onClick={onRemoveBrokerLogo}
                    >
                      Remove override
                    </Button>
                  )}
                </div>
                <div className="text-2xs text-fgdim">
                  When set, the broker portal (<code className="text-fg">/login</code>
                  &nbsp;and chrome) shows this logo instead of the default.
                  Client portal + mobile app are unaffected and continue
                  using the default logo. Leave empty to use the default
                  on both portals.
                </div>
              </div>
            </div>

            {/* Display name + subtitle + colour + preset */}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <Field label="Display name (required)">
                <input
                  className="w-full rounded border border-line bg-ink-800 px-2 py-1.5 text-xs text-fg outline-none focus:border-brand-500"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  placeholder="e.g. Rahmah Box"
                />
              </Field>
              <Field label="Subtitle">
                <input
                  className="w-full rounded border border-line bg-ink-800 px-2 py-1.5 text-xs text-fg outline-none focus:border-brand-500"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  maxLength={100}
                  placeholder="Trading Terminal"
                />
              </Field>
              <Field label="Primary colour">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    className="h-8 w-12 cursor-pointer rounded border border-line bg-ink-800"
                    value={primary}
                    onChange={(e) => setPrimary(e.target.value)}
                  />
                  <input
                    className="w-full rounded border border-line bg-ink-800 px-2 py-1.5 font-mono text-xs text-fg outline-none focus:border-brand-500"
                    value={primary}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      if (/^#[0-9a-fA-F]{0,6}$/.test(v)) setPrimary(v);
                    }}
                    maxLength={7}
                  />
                </div>
              </Field>
              <Field label="Theme preset">
                <div className="flex gap-1">
                  {(["DARK", "LIGHT"] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPreset(p)}
                      className={`rounded border px-2 py-1.5 text-xs ${
                        preset === p
                          ? "border-brand-500 bg-brand-500/15 text-brand-400"
                          : "border-line bg-ink-800 text-fgdim hover:text-fg"
                      }`}
                    >
                      {p === "DARK" ? "Dark" : "Light"}
                    </button>
                  ))}
                </div>
              </Field>
            </div>

            {errMsg && (
              <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">
                {errMsg}
              </div>
            )}
            {okMsg && (
              <div className="rounded border border-good/40 bg-good/10 px-2 py-1.5 text-xs text-good">
                {okMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              {isDirty && (
                <div className="text-2xs text-warn">Unsaved changes</div>
              )}
              <Button
                size="sm"
                variant="brand"
                onClick={onSave}
                disabled={busy || !isDirty || !name.trim()}
              >
                {busy ? "Saving…" : "Save branding"}
              </Button>
            </div>

            <div className="text-2xs text-fgdim">
              Every save snapshots a new version row in
              <code className="ml-1 text-fg">tenantBrandingVersion</code>. Revert
              via the version-history link above. White-label tenant state flips
              to <code className="text-fg">READY</code> as soon as a logo is set.
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-2xs uppercase tracking-wide text-fgdim">{label}</div>
      {children}
    </div>
  );
}
