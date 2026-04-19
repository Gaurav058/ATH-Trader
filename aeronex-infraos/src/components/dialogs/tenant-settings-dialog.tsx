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
  plan: string;
  environment: string;
  lifecycle?: string;
};

export function TenantSettingsDialog({
  open, onClose, tenant, onUpdated,
}: { open: boolean; onClose: () => void; tenant: TenantData | null; onUpdated: () => void }) {
  const [form, setForm] = React.useState({ name: "", legalEntity: "", region: "MEA", primaryDomain: "", plan: "STANDARD", environment: "STAGE", lifecycle: "LIVE" });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (tenant) {
      setForm({
        name: tenant.name ?? "",
        legalEntity: tenant.legalEntity ?? "",
        region: tenant.region ?? "MEA",
        primaryDomain: tenant.primaryDomain ?? "",
        plan: tenant.plan ?? "STANDARD",
        environment: tenant.environment ?? "STAGE",
        lifecycle: tenant.lifecycle ?? "LIVE",
      });
    }
  }, [tenant]);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setBusy(true); setError(null);
    try {
      await apiPatch(`/api/tenants/${tenant.id}`, form);
      onUpdated(); onClose();
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : "Update failed");
    } finally { setBusy(false); }
  }

  if (!tenant) return null;

  return (
    <Modal open={open} onClose={onClose} title={`Settings — ${tenant.id}`} width={520}>
      <form onSubmit={submit} className="space-y-3">
        <Row label="Broker ID"><Input value={tenant.id} disabled className="opacity-60" /></Row>
        <Row label="Name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} /></Row>
        <Row label="Legal Entity"><Input value={form.legalEntity} onChange={(e) => set("legalEntity", e.target.value)} /></Row>
        <Row label="Region">
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.region} onChange={(e) => set("region", e.target.value)}>
            {["MEA", "APAC", "EU", "LATAM", "NA", "Global"].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Row>
        <Row label="Primary Domain"><Input value={form.primaryDomain} onChange={(e) => set("primaryDomain", e.target.value)} /></Row>
        <div className="grid grid-cols-3 gap-3">
          <Row label="Plan">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.plan} onChange={(e) => set("plan", e.target.value)}>
              {["STANDARD", "PRO", "ENTERPRISE"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          <Row label="Environment">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.environment} onChange={(e) => set("environment", e.target.value)}>
              {["STAGE", "PROD", "DEV"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          <Row label="Lifecycle">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={form.lifecycle} onChange={(e) => set("lifecycle", e.target.value)}>
              {["LIVE", "ONBOARDING", "PROVISIONING", "QA_REVIEW", "RESTRICTED", "SUSPENDED", "ARCHIVED"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
        </div>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Saving…" : "Save Changes"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-fgdim">
      <div className="mb-1">{label}</div>
      {children}
    </label>
  );
}
