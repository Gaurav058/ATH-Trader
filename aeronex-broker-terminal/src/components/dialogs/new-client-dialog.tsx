"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError } from "@/lib/api-client";

type CreatedLogin = {
  userId: string;
  email: string;
  name: string;
  tempPassword: string;
  mustChangePassword: boolean;
};

type CreateClientResponse = {
  client: {
    id: string;
    code: string;
    name: string;
    email: string;
    tenantId: string;
  };
  login: CreatedLogin;
};

export function NewClientDialog({
  open, onClose, onCreated,
}: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = React.useState({
    firstName: "",
    lastName: "",
    email: "",
    country: "",
    kyc: "NONE" as "NONE" | "PENDING" | "BASIC" | "FULL",
    maxAccounts: 3,
  });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [created, setCreated] = React.useState<CreateClientResponse | null>(null);

  function set<K extends keyof typeof form>(k: K, v: typeof form[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function resetAndClose() {
    setCreated(null);
    setForm({ firstName: "", lastName: "", email: "", country: "", kyc: "NONE", maxAccounts: 3 });
    setError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await apiPost<CreateClientResponse>("/api/clients", form);
      setCreated(res);
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : "Create failed");
    } finally { setBusy(false); }
  }

  // ── Success view: one-time credentials reveal ──────────────────────────
  if (created) {
    return (
      <Modal open={open} onClose={resetAndClose} title="Client onboarded — Initial login credentials">
        <div className="space-y-3">
          <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
            <div className="font-semibold mb-1">Save this password now.</div>
            This is the only time the temporary password is shown. After this dialog closes
            it cannot be retrieved — only reset. Send it to the client over a secure channel;
            they will be required to change it on first login.
          </div>

          <CredRow label="Client"        value={`${created.client.name} (${created.client.code})`} />
          <CredRow label="Login Email"   value={created.login.email} copyable />
          <CredRow label="Temp Password" value={created.login.tempPassword} copyable mono />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => {
                const text =
                  `AVORA CAPITAL client onboarding\n` +
                  `Client: ${created.client.name} (${created.client.code})\n` +
                  `Login Email: ${created.login.email}\n` +
                  `Temp Password: ${created.login.tempPassword}\n` +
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
    <Modal open={open} onClose={onClose} title="Onboard New Client">
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-2xs text-fgdim">
          Creates the client record and their login credentials atomically. A one-time
          temporary password will be displayed on success.
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Row label="First Name"><Input value={form.firstName} onChange={(e) => set("firstName", e.target.value)} placeholder="Jane" /></Row>
          <Row label="Last Name"><Input value={form.lastName} onChange={(e) => set("lastName", e.target.value)} placeholder="Doe" /></Row>
        </div>
        <Row label="Email">
          <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="jane.doe@example.com" />
        </Row>
        <div className="grid grid-cols-2 gap-3">
          <Row label="Country">
            <Input value={form.country} onChange={(e) => set("country", e.target.value)} placeholder="UAE" />
          </Row>
          <Row label="Max Accounts">
            <Input
              type="number" min={1} max={20}
              value={form.maxAccounts}
              onChange={(e) => set("maxAccounts", Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
            />
          </Row>
        </div>
        <Row label="KYC Status">
          <select
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={form.kyc}
            onChange={(e) => set("kyc", e.target.value as typeof form.kyc)}
          >
            <option value="NONE">NONE — not submitted</option>
            <option value="PENDING">PENDING — awaiting review</option>
            <option value="BASIC">BASIC — ID + email verified</option>
            <option value="FULL">FULL — ID + address + PoF verified</option>
          </select>
        </Row>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Onboarding…" : "Create Client + Login"}</Button>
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
