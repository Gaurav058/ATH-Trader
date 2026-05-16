"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError } from "@/lib/api-client";

type CreatedAdmin = {
  id: string;
  email: string;
  name: string;
  tempPassword: string;
  mustChangePassword: boolean;
};

type CreateTenantResponse = {
  id: string;
  name: string;
  initialAdmin: CreatedAdmin;
};

export function NewTenantDialog({
  open, onClose, onCreated,
}: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = React.useState({
    id: "BRK-", name: "", legalEntity: "", region: "MEA",
    primaryDomain: "", plan: "STANDARD", environment: "STAGE",
    adminEmail: "", adminName: "",
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [created, setCreated] = React.useState<{ tenantId: string; tenantName: string; admin: CreatedAdmin } | null>(null);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function resetAndClose() {
    setCreated(null);
    setForm({
      id: "BRK-", name: "", legalEntity: "", region: "MEA",
      primaryDomain: "", plan: "STANDARD", environment: "STAGE",
      adminEmail: "", adminName: "",
    });
    setError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await apiPost<CreateTenantResponse>("/api/tenants", form);
      setCreated({ tenantId: res.id, tenantName: res.name, admin: res.initialAdmin });
      onCreated(); // refresh the parent list immediately
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : "Create failed");
    } finally { setBusy(false); }
  }

  // ── Success view: one-time credentials reveal ──────────────────────────
  if (created) {
    return (
      <Modal open={open} onClose={resetAndClose} title="Tenant created — Initial admin credentials">
        <div className="space-y-3">
          <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
            <div className="font-semibold mb-1">Save this password now.</div>
            This is the only time the temporary password is shown. After this dialog closes
            it cannot be retrieved — only reset. Send it to the broker admin over a secure
            channel; they will be required to change it on first login.
          </div>

          <CredRow label="Tenant"        value={`${created.tenantName} (${created.tenantId})`} />
          <CredRow label="Admin Name"    value={created.admin.name} />
          <CredRow label="Admin Email"   value={created.admin.email} copyable />
          <CredRow label="Temp Password" value={created.admin.tempPassword} copyable mono />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => {
                const text =
                  `AeroNex broker provisioning\n` +
                  `Tenant: ${created.tenantName} (${created.tenantId})\n` +
                  `Admin Email: ${created.admin.email}\n` +
                  `Temp Password: ${created.admin.tempPassword}\n` +
                  `Change required on first login.`;
                navigator.clipboard?.writeText(text).catch(() => {});
              }}
            >Copy all</Button>
            <Button type="button" size="sm" variant="brand" onClick={resetAndClose}>I&apos;ve saved it</Button>
          </div>
        </div>
      </Modal>
    );
  }

  // ── Form view ──────────────────────────────────────────────────────────
  return (
    <Modal open={open} onClose={onClose} title="New Tenant">
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-2xs text-fgdim">
          Creates the tenant and its initial <span className="text-fg">BROKER_ADMIN</span> user
          atomically. A one-time temporary password will be displayed on success.
        </div>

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

        <div className="mt-2 border-t border-line pt-3 text-2xs uppercase tracking-wider text-fgdim">
          Initial Broker Admin
        </div>
        <Row label="Admin Full Name"><Input value={form.adminName} onChange={(e) => set("adminName", e.target.value)} placeholder="Sarah Chen" /></Row>
        <Row label="Admin Email"><Input type="email" value={form.adminEmail} onChange={(e) => set("adminEmail", e.target.value)} placeholder="admin@halcyonfx.com" /></Row>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Creating…" : "Create Tenant + Admin"}</Button>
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

function CredRow({ label, value, copyable, mono }: { label: string; value: string; copyable?: boolean; mono?: boolean }) {
  const [copied, setCopied] = React.useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  }
  return (
    <div className="flex items-start gap-2">
      <div className="w-32 shrink-0 pt-1 text-2xs uppercase tracking-wider text-fgdim">{label}</div>
      <div className={`flex-1 rounded border border-line bg-ink-900 px-2 py-1 text-xs ${mono ? "font-mono" : ""} break-all`}>{value}</div>
      {copyable && (
        <button type="button" onClick={copy} className="shrink-0 rounded border border-line px-2 py-1 text-2xs text-fgdim hover:text-fg hover:border-brand-500/40">
          {copied ? "Copied" : "Copy"}
        </button>
      )}
    </div>
  );
}
