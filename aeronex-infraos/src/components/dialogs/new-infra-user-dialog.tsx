"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError } from "@/lib/api-client";

/**
 * NewInfraUserDialog — provision a new INFRAOS-realm user from the
 * Access Control page. We never ask for a password: the API generates a
 * 144-bit temp password server-side (POST /api/users) and returns it ONCE
 * in the response. We display it here with copy controls + an "I've saved
 * it" confirmation, after which the secret is gone (only resettable).
 *
 * `mustChangePassword` is always true for newly-minted admins → the
 * RealmGuard middleware will redirect them to /change-password on first
 * login.
 */

const INFRAOS_ROLES = [
  { key: "PROVIDER_ADMIN", label: "PROVIDER_ADMIN  — full cross-tenant write + role assignment" },
  { key: "SUPPORT",        label: "SUPPORT         — support reads + ticket replies" },
  { key: "SECURITY",       label: "SECURITY        — audit, access reviews, incident reads" },
  { key: "BILLING",        label: "BILLING         — invoices, plan changes, billing-only" },
  { key: "READ_ONLY",      label: "READ_ONLY       — read-only across all tenants" },
] as const;

type CreatedUser = {
  id: string;
  email: string;
  name: string;
  realm: string;
  role: string;
  tempPassword?: string;
  mustChangePassword?: boolean;
};

export function NewInfraUserDialog({
  open, onClose, onCreated,
}: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = React.useState<{ email: string; name: string; role: typeof INFRAOS_ROLES[number]["key"] }>({
    email: "",
    name: "",
    role: "PROVIDER_ADMIN",
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [created, setCreated] = React.useState<CreatedUser | null>(null);

  function set<K extends keyof typeof form>(k: K, v: typeof form[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function resetAndClose() {
    setCreated(null);
    setForm({ email: "", name: "", role: "PROVIDER_ADMIN" });
    setError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      // Note: no `password` field — server generates it. We DO send
      // realm + mustChangePassword:true so the API knows we want the
      // one-time-reveal flow.
      const res = await apiPost<CreatedUser>("/api/users", {
        email: form.email.trim().toLowerCase(),
        name:  form.name.trim(),
        realm: "INFRAOS",
        role:  form.role,
        mustChangePassword: true,
      });
      if (!res.tempPassword) {
        // Defensive: if the API ever stops echoing tempPassword we want
        // to fail loud rather than silently produce a locked-out admin.
        throw new Error("Server did not return a temp password");
      }
      setCreated(res);
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : (err instanceof Error ? err.message : "Create failed"));
    } finally { setBusy(false); }
  }

  // ── Success view: one-time credentials reveal ──────────────────────────
  if (created && created.tempPassword) {
    return (
      <Modal open={open} onClose={resetAndClose} title="InfraOS admin provisioned — Initial login credentials" width={520}>
        <div className="space-y-3">
          <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
            <div className="font-semibold mb-1">Save this password now.</div>
            This is the only time the temporary password is shown. After this dialog closes
            it cannot be retrieved — only reset. The user will be required to change it
            on first login, and (recommended) enroll 2FA from /security/my-account.
          </div>

          <CredRow label="Name"          value={created.name} />
          <CredRow label="Role"          value={created.role} />
          <CredRow label="Login Email"   value={created.email} copyable />
          <CredRow label="Temp Password" value={created.tempPassword} copyable mono />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => {
                const text =
                  `AVORA CAPITAL InfraOS admin provisioning\n` +
                  `Name: ${created.name}\n` +
                  `Role: ${created.role}\n` +
                  `Login Email: ${created.email}\n` +
                  `Temp Password: ${created.tempPassword}\n` +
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
    <Modal open={open} onClose={onClose} title="Add InfraOS Admin" width={460}>
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-2xs text-fgdim">
          Creates a cross-tenant InfraOS account with a server-generated
          temporary password (shown once on success). The user must change it
          on first login.
        </div>

        <Row label="Name">
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Gaurav Sharma" />
        </Row>
        <Row label="Login Email">
          <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="admin@aeronexsoftsolutions.com" />
        </Row>
        <Row label="Role">
          <select
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg font-mono"
            value={form.role}
            onChange={(e) => set("role", e.target.value as typeof form.role)}
          >
            {INFRAOS_ROLES.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
        </Row>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Provisioning…" : "Create Admin"}</Button>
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
