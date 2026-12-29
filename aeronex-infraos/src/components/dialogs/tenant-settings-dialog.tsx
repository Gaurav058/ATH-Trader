"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPatch, ApiError } from "@/lib/api-client";

type TenantData = {
  id: string;
  name: string;
  legalEntity: string;
  region: string;
  primaryDomain: string;
  contactPhone?: string | null;
  contactAddress?: string | null;
  plan: string;
  environment: string;
  billingCycle?: string;
  lifecycle?: string;
  launch?: string;
  payment?: string;
  compliance?: string;
  security?: string;
  whiteLabel?: string;
  supportEngineer?: string | null;
};

// All fields the operator can edit. Mirrors the PatchTenant Zod schema in
// the API. We send `reason` separately so it's logged but never written
// onto the tenant row.
type EditForm = {
  name: string; legalEntity: string; region: string; primaryDomain: string;
  contactPhone: string; contactAddress: string;
  plan: string; environment: string; billingCycle: string;
  lifecycle: string; launch: string;
  payment: string; compliance: string; security: string; whiteLabel: string;
  supportEngineer: string;
  reason: string;
};

const EMPTY: EditForm = {
  name: "", legalEntity: "", region: "MEA", primaryDomain: "",
  contactPhone: "", contactAddress: "",
  plan: "STANDARD", environment: "STAGE", billingCycle: "MONTHLY",
  lifecycle: "LIVE", launch: "PLANNED",
  payment: "PAID", compliance: "NOT_CONFIGURED", security: "SAFE", whiteLabel: "DRAFT",
  supportEngineer: "",
  reason: "",
};

export function TenantSettingsDialog({
  open, onClose, tenant, onUpdated,
}: { open: boolean; onClose: () => void; tenant: TenantData | null; onUpdated: () => void }) {
  const [form, setForm] = React.useState<EditForm>(EMPTY);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [section, setSection] = React.useState<"identity" | "commercial" | "ops">("identity");

  React.useEffect(() => {
    if (tenant) {
      setForm({
        name: tenant.name ?? "",
        legalEntity: tenant.legalEntity ?? "",
        region: tenant.region ?? "MEA",
        primaryDomain: tenant.primaryDomain ?? "",
        contactPhone: tenant.contactPhone ?? "",
        contactAddress: tenant.contactAddress ?? "",
        plan: tenant.plan ?? "STANDARD",
        environment: tenant.environment ?? "STAGE",
        billingCycle: tenant.billingCycle ?? "MONTHLY",
        lifecycle: tenant.lifecycle ?? "LIVE",
        launch: tenant.launch ?? "PLANNED",
        payment: tenant.payment ?? "PAID",
        compliance: tenant.compliance ?? "NOT_CONFIGURED",
        security: tenant.security ?? "SAFE",
        whiteLabel: tenant.whiteLabel ?? "DRAFT",
        supportEngineer: tenant.supportEngineer ?? "",
        reason: "",
      });
      setSection("identity");
      setError(null);
    }
  }, [tenant]);

  function set<K extends keyof EditForm>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  // Compute the diff vs. the original tenant — we only PATCH fields that
  // actually changed. Keeps the audit log compact + meaningful.
  function buildPatch(): Partial<EditForm> {
    if (!tenant) return {};
    const orig: Partial<EditForm> = {
      name: tenant.name ?? "",
      legalEntity: tenant.legalEntity ?? "",
      region: tenant.region ?? "MEA",
      primaryDomain: tenant.primaryDomain ?? "",
      contactPhone: tenant.contactPhone ?? "",
      contactAddress: tenant.contactAddress ?? "",
      plan: tenant.plan ?? "STANDARD",
      environment: tenant.environment ?? "STAGE",
      billingCycle: tenant.billingCycle ?? "MONTHLY",
      lifecycle: tenant.lifecycle ?? "LIVE",
      launch: tenant.launch ?? "PLANNED",
      payment: tenant.payment ?? "PAID",
      compliance: tenant.compliance ?? "NOT_CONFIGURED",
      security: tenant.security ?? "SAFE",
      whiteLabel: tenant.whiteLabel ?? "DRAFT",
      supportEngineer: tenant.supportEngineer ?? "",
    };
    const patch: Partial<EditForm> = {};
    (Object.keys(orig) as Array<keyof EditForm>).forEach((k) => {
      if (form[k] !== orig[k]) patch[k] = form[k];
    });
    // Always send `reason` if the operator filled it in — even if no other
    // field changed, an empty PATCH with just a reason is meaningless, so
    // we only include it alongside actual changes.
    if (Object.keys(patch).length > 0 && form.reason.trim()) {
      patch.reason = form.reason.trim();
    }
    return patch;
  }

  const patch = buildPatch();
  const hasChanges = Object.keys(patch).filter((k) => k !== "reason").length > 0;
  // Destructive lifecycle transitions require a non-empty reason for audit.
  const destructive = patch.lifecycle === "SUSPENDED" || patch.lifecycle === "RESTRICTED" || patch.lifecycle === "ARCHIVED";
  const needsReason = destructive && !form.reason.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    if (!hasChanges) { onClose(); return; }
    if (needsReason) { setError("A reason is required when suspending, restricting, or archiving a tenant."); return; }
    setBusy(true); setError(null);
    try {
      await apiPatch(`/api/tenants/${tenant.id}`, patch);
      onUpdated(); onClose();
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : "Update failed");
    } finally { setBusy(false); }
  }

  if (!tenant) return null;

  return (
    <Modal open={open} onClose={onClose} title={`Settings — ${tenant.id}`} width={620}>
      <form onSubmit={submit} className="space-y-3">
        {/* Section tabs */}
        <div className="flex gap-1 border-b border-line">
          {(["identity", "commercial", "ops"] as const).map((s) => (
            <button
              key={s} type="button" onClick={() => setSection(s)}
              className={`px-3 py-1.5 text-xs capitalize border-b-2 -mb-px transition-colors ${
                section === s ? "border-brand-500 text-fg" : "border-transparent text-fgdim hover:text-fg"
              }`}
            >{s}</button>
          ))}
        </div>

        {section === "identity" && (
          <div className="space-y-3">
            <Row label="Broker ID"><Input value={tenant.id} disabled className="opacity-60" /></Row>
            <Row label="Name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} /></Row>
            <Row label="Legal Entity"><Input value={form.legalEntity} onChange={(e) => set("legalEntity", e.target.value)} /></Row>
            <div className="grid grid-cols-2 gap-3">
              <Row label="Region">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.region} onChange={(e) => set("region", e.target.value)}>
                  {["MEA", "APAC", "EU", "LATAM", "NA", "Global"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
              <Row label="Primary Domain"><Input value={form.primaryDomain} onChange={(e) => set("primaryDomain", e.target.value)} /></Row>
            </div>
            <Row label="Contact Phone"><Input value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} placeholder="+971-50-123-4567" /></Row>
            <Row label="Physical Address">
              <textarea
                value={form.contactAddress} onChange={(e) => set("contactAddress", e.target.value)} rows={2}
                placeholder="Office address, city, country"
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg outline-none focus:border-brand-500/40"
              />
            </Row>
          </div>
        )}

        {section === "commercial" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Row label="Plan">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.plan} onChange={(e) => set("plan", e.target.value)}>
                  {["STANDARD", "PRO", "ENTERPRISE", "CUSTOM"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
              <Row label="Environment">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.environment} onChange={(e) => set("environment", e.target.value)}>
                  {["STAGE", "PROD", "DEV"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Row label="Billing Cycle">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.billingCycle} onChange={(e) => set("billingCycle", e.target.value)}>
                  {["MONTHLY", "QUARTERLY", "ANNUAL"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
              <Row label="Payment Status">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.payment} onChange={(e) => set("payment", e.target.value)}>
                  {["PAID", "DUE_SOON", "GRACE", "OVERDUE", "SUSPENSION_RISK", "SUSPENDED_BILLING"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
            </div>
            <Row label="Support Engineer" hint="Email or username of the AVORA CAPITAL owner for this tenant">
              <Input value={form.supportEngineer} onChange={(e) => set("supportEngineer", e.target.value)} placeholder="ops@avoracapital.co.in" />
            </Row>
          </div>
        )}

        {section === "ops" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Row label="Lifecycle">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.lifecycle} onChange={(e) => set("lifecycle", e.target.value)}>
                  {["DRAFT", "ONBOARDING", "PROVISIONING", "CONFIG_PENDING", "QA_REVIEW", "READY", "LIVE", "RESTRICTED", "SUSPENDED", "EXPIRED", "ARCHIVED"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
              <Row label="Launch">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.launch} onChange={(e) => set("launch", e.target.value)}>
                  {["PLANNED", "GO_LIVE", "POST_LAUNCH"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Row label="Compliance">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.compliance} onChange={(e) => set("compliance", e.target.value)}>
                  {["NOT_CONFIGURED", "PARTIAL", "CONFIGURED", "AT_RISK", "ESCALATED"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
              <Row label="Security">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.security} onChange={(e) => set("security", e.target.value)}>
                  {["SAFE", "GUARDED", "ELEVATED", "HIGH_RISK", "CRITICAL"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
              <Row label="White Label">
                <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.whiteLabel} onChange={(e) => set("whiteLabel", e.target.value)}>
                  {["DRAFT", "PARTIAL", "READY", "LIVE"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Row>
            </div>
            {destructive && (
              <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-2xs text-warn">
                Suspending, restricting, or archiving a tenant is destructive — broker users
                will lose access. A reason is required and will be written to the audit log.
              </div>
            )}
            <Row label="Reason / Audit Note" hint={destructive ? "Required for destructive changes" : "Optional — only logged if other fields change"}>
              <Input value={form.reason} onChange={(e) => set("reason", e.target.value)} placeholder="e.g. Late payment 30+ days · ticket OPS-1234" />
            </Row>
          </div>
        )}

        {/* Diff preview — shows operator exactly what will be PATCHed */}
        {hasChanges && (
          <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-2xs text-fgdim">
            <span className="text-fg">Will update:</span>{" "}
            {Object.keys(patch).filter((k) => k !== "reason").join(", ")}
          </div>
        )}

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy || !hasChanges}>{busy ? "Saving…" : hasChanges ? "Save Changes" : "No Changes"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({
  label, children, hint,
}: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block text-xs text-fgdim">
      <div className="mb-1 flex items-center gap-1">
        <span>{label}</span>
        {hint && <span className="ml-1 text-2xs text-fgdim/70">— {hint}</span>}
      </div>
      {children}
    </label>
  );
}
