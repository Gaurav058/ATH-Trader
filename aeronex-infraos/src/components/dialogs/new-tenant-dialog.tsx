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
  // NOTE: Broker ID is no longer in the form — server auto-generates BRK-####
  // starting at BRK-1001. See aeronex-api /api/tenants POST handler.
  const [form, setForm] = React.useState({
    name: "", legalEntity: "", region: "MEA",
    primaryDomain: "", contactPhone: "", contactAddress: "",
    plan: "STANDARD", billingCycle: "MONTHLY",
    environment: "STAGE", lifecycle: "ONBOARDING",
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
      name: "", legalEntity: "", region: "MEA",
      primaryDomain: "", contactPhone: "", contactAddress: "",
      plan: "STANDARD", billingCycle: "MONTHLY",
      environment: "STAGE", lifecycle: "ONBOARDING",
      adminEmail: "", adminName: "",
    });
    setError(null);
    onClose();
  }

  // Client-side validation — runs on every render so the submit button can
  // light up only when the form is actually valid. Mirrors server-side
  // Zod constraints in /api/tenants POST schema (min lengths + email shape).
  // Broker ID is no longer validated here because it's server-generated.
  const validationErrors: Partial<Record<keyof typeof form, string>> = {};
  if (form.name && form.name.length < 2)             validationErrors.name = "At least 2 characters";
  if (form.legalEntity && form.legalEntity.length < 2) validationErrors.legalEntity = "At least 2 characters";
  if (form.contactPhone && form.contactPhone.length < 5) validationErrors.contactPhone = "At least 5 characters";
  if (form.contactAddress && form.contactAddress.length < 5) validationErrors.contactAddress = "At least 5 characters";
  if (form.adminEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.adminEmail)) validationErrors.adminEmail = "Invalid email";
  if (form.adminName && form.adminName.length < 2)   validationErrors.adminName = "At least 2 characters";

  const requiredFilled =
    form.name.length >= 2 &&
    form.legalEntity.length >= 2 &&
    form.contactPhone.length >= 5 &&
    form.contactAddress.length >= 5 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.adminEmail) &&
    form.adminName.length >= 2;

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
          <div className="mt-1 text-2xs text-fgdim/70">
            <span className="text-fg">Broker ID</span> is auto-assigned in sequence (BRK-1001, BRK-1002, …).
            Fields marked <span className="text-bad">*</span> are required.
          </div>
        </div>

        <Row label="Name" required error={validationErrors.name}>
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Halcyon Markets" />
        </Row>
        <Row label="Legal Entity" required error={validationErrors.legalEntity}>
          <Input value={form.legalEntity} onChange={(e) => set("legalEntity", e.target.value)} placeholder="Halcyon Markets Ltd (SC)" />
        </Row>
        <Row label="Region" required>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={form.region} onChange={(e) => set("region", e.target.value)}>
            {["MEA", "APAC", "EU", "LATAM", "NA", "Global"].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Row>
        <Row label="Primary Domain" hint="Optional — set later if not finalized">
          <Input value={form.primaryDomain} onChange={(e) => set("primaryDomain", e.target.value)} placeholder="trade.halcyonfx.com" />
        </Row>
        <Row label="Contact Phone" required error={validationErrors.contactPhone}>
          <Input value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} placeholder="+971-50-123-4567" />
        </Row>
        <Row label="Physical Address" required error={validationErrors.contactAddress}>
          <textarea
            value={form.contactAddress}
            onChange={(e) => set("contactAddress", e.target.value)}
            placeholder="Office address, city, country"
            rows={2}
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg outline-none focus:border-brand-500/40"
          />
        </Row>
        <div className="grid grid-cols-2 gap-3">
          <Row label="Plan" required>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.plan} onChange={(e) => set("plan", e.target.value)}>
              {["STANDARD", "PRO", "ENTERPRISE"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          <Row label="Billing Cycle" required>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.billingCycle} onChange={(e) => set("billingCycle", e.target.value)}>
              {["MONTHLY", "QUARTERLY", "ANNUAL"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          <Row label="Environment" required>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.environment} onChange={(e) => set("environment", e.target.value)}>
              {["STAGE", "PROD", "DEV"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          {/* Lifecycle: only "creation-appropriate" states are offered here.
              RESTRICTED / SUSPENDED / EXPIRED / ARCHIVED are reachable later
              via the tenant Settings dialog → Lifecycle tab. Keeping the
              create form free of those states prevents accidental DOA tenants. */}
          <Row label="Lifecycle" required>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.lifecycle} onChange={(e) => set("lifecycle", e.target.value)}>
              {["ONBOARDING", "DRAFT", "PROVISIONING", "CONFIG_PENDING", "QA_REVIEW", "READY", "LIVE"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
        </div>

        <div className="mt-2 border-t border-line pt-3 text-2xs uppercase tracking-wider text-fgdim">
          Initial Broker Admin
        </div>
        <Row label="Admin Full Name" required error={validationErrors.adminName}>
          <Input value={form.adminName} onChange={(e) => set("adminName", e.target.value)} placeholder="Sarah Chen" />
        </Row>
        <Row label="Admin Email" required error={validationErrors.adminEmail}>
          <Input type="email" value={form.adminEmail} onChange={(e) => set("adminEmail", e.target.value)} placeholder="admin@halcyonfx.com" />
        </Row>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy || !requiredFilled}>{busy ? "Creating…" : "Create Tenant + Admin"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({
  label, children, required, error, hint,
}: { label: string; children: React.ReactNode; required?: boolean; error?: string; hint?: string }) {
  return (
    <label className="block text-xs text-fgdim">
      <div className="mb-1 flex items-center gap-1">
        <span>{label}</span>
        {required && <span className="text-bad">*</span>}
        {hint && !error && <span className="ml-1 text-2xs text-fgdim/70">— {hint}</span>}
      </div>
      {children}
      {error && <div className="mt-1 text-2xs text-bad">{error}</div>}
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
