"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError } from "@/lib/api-client";

export function NewTenantDialog({
  open, onClose, onCreated,
}: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = React.useState({
    id: "BRK-", name: "", legalEntity: "", region: "MEA",
    primaryDomain: "", plan: "STANDARD", environment: "STAGE",
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await apiPost("/api/tenants", form);
      onCreated(); onClose();
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : "Create failed");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Tenant">
      <form onSubmit={submit} className="space-y-3">
        <Row label="Broker ID"><Input value={form.id} onChange={(e) => set("id", e.target.value)} placeholder="BRK-1010" /></Row>
        <Row label="Name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Halcyon Markets" /></Row>
        <Row label="Legal Entity"><Input value={form.legalEntity} onChange={(e) => set("legalEntity", e.target.value)} placeholder="Halcyon Markets Ltd (SC)" /></Row>
        <Row label="Region">
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={form.region} onChange={(e) => set("region", e.target.value)}>
            {["MEA", "APAC", "EU", "LATAM", "NA", "Global"].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Row>
        <Row label="Primary Domain"><Input value={form.primaryDomain} onChange={(e) => set("primaryDomain", e.target.value)} placeholder="trade.halcyonfx.com" /></Row>
        <div className="grid grid-cols-2 gap-3">
          <Row label="Plan">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.plan} onChange={(e) => set("plan", e.target.value)}>
              {["STANDARD", "PRO", "ENTERPRISE"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          <Row label="Environment">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.environment} onChange={(e) => set("environment", e.target.value)}>
              {["STAGE", "PROD", "DEV"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
        </div>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Creating…" : "Create Tenant"}</Button>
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
