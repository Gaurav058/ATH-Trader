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

/**
 * R5: the API now creates an EmailDraft instead of auto-sending. The dialog
 * surfaces the draft id + resolved portal URL so the operator can jump to
 * the Drafts page and send the welcome manually.
 */
type WelcomeDraftStatus =
  | { draftId: string; toEmail: string; portalUrl: string }
  | { error: string };

type CreateTenantResponse = {
  id: string;
  name: string;
  brokerPortalHost: string | null;
  brokerPortalPath: string | null;
  clientPortalHost: string | null;
  clientPortalPath: string | null;
  domainStatus: "PENDING_DNS" | "VERIFYING" | "LIVE" | "FAILED";
  initialAdmin: CreatedAdmin;
  paymentId: string | null;
  welcomeDraft?: WelcomeDraftStatus | null;
};

const EMPTY_FORM = {
  // Tenant basics
  name: "", legalEntity: "", region: "MEA",
  primaryDomain: "", contactPhone: "", contactAddress: "",
  plan: "STANDARD", billingCycle: "MONTHLY",
  environment: "STAGE", lifecycle: "ONBOARDING",

  // R3: per-broker domain config
  brokerPortalHost:   "",
  brokerPortalPath:   "",
  clientPortalHost:   "",
  clientPortalPath:   "",
  brokerSupportEmail: "",
  domainOwnership:    "BROKER_OWNED" as "BROKER_OWNED" | "AERONEX_REGISTERED",

  // Initial admin
  adminEmail: "", adminName: "",

  // R4: optional payment capture (operator decides whether to fill these in)
  payAmount:      "",
  payCurrency:    "USD",
  payMethod:      "BANK_TRANSFER",
  payReference:   "",
  payPeriodStart: "",
  payPeriodEnd:   "",
  payNotes:       "",
};

export function NewTenantDialog({
  open, onClose, onCreated,
}: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [created, setCreated] = React.useState<{
    tenantId: string;
    tenantName: string;
    admin: CreatedAdmin;
    brokerPortalHost: string | null;
    brokerPortalPath: string | null;
    clientPortalHost: string | null;
    clientPortalPath: string | null;
    domainStatus: CreateTenantResponse["domainStatus"];
    paymentId: string | null;
    welcomeDraft: CreateTenantResponse["welcomeDraft"];
  } | null>(null);

  function set<K extends keyof typeof form>(k: K, v: typeof form[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function resetAndClose() {
    setCreated(null);
    setForm(EMPTY_FORM);
    setError(null);
    onClose();
  }

  // Client-side validation (parallels server Zod).
  const ve: Partial<Record<keyof typeof form, string>> = {};
  if (form.name && form.name.length < 2)               ve.name = "At least 2 characters";
  if (form.legalEntity && form.legalEntity.length < 2) ve.legalEntity = "At least 2 characters";
  if (form.contactPhone && form.contactPhone.length < 5) ve.contactPhone = "At least 5 characters";
  if (form.contactAddress && form.contactAddress.length < 5) ve.contactAddress = "At least 5 characters";
  if (form.adminEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.adminEmail)) ve.adminEmail = "Invalid email";
  if (form.adminName && form.adminName.length < 2)     ve.adminName = "At least 2 characters";
  if (form.brokerSupportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.brokerSupportEmail)) ve.brokerSupportEmail = "Invalid email";

  const hostRe = /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$/;
  const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
  if (form.brokerPortalHost && !hostRe.test(form.brokerPortalHost)) ve.brokerPortalHost = "Hostname only — no scheme/path";
  if (form.clientPortalHost && !hostRe.test(form.clientPortalHost)) ve.clientPortalHost = "Hostname only — no scheme/path";
  if (form.brokerPortalPath && !slugRe.test(form.brokerPortalPath)) ve.brokerPortalPath = "lowercase letters, digits, hyphens";
  if (form.clientPortalPath && !slugRe.test(form.clientPortalPath)) ve.clientPortalPath = "lowercase letters, digits, hyphens";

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
      // Build payload — strip empty optional strings so server Zod
      // .optional() doesn't see empty strings (which would fail .email()
      // and hostname validators).
      const payload: Record<string, unknown> = {
        name: form.name,
        legalEntity: form.legalEntity,
        region: form.region,
        primaryDomain: form.primaryDomain || undefined,
        contactPhone:   form.contactPhone,
        contactAddress: form.contactAddress,
        plan: form.plan,
        billingCycle: form.billingCycle,
        environment: form.environment,
        lifecycle: form.lifecycle,
        adminEmail: form.adminEmail,
        adminName:  form.adminName,
        domainOwnership: form.domainOwnership,
      };
      if (form.brokerPortalHost)   payload.brokerPortalHost = form.brokerPortalHost;
      if (form.brokerPortalPath)   payload.brokerPortalPath = form.brokerPortalPath;
      if (form.clientPortalHost)   payload.clientPortalHost = form.clientPortalHost;
      if (form.clientPortalPath)   payload.clientPortalPath = form.clientPortalPath;
      if (form.brokerSupportEmail) payload.brokerSupportEmail = form.brokerSupportEmail;

      // Payment is only sent if all four required payment fields are filled.
      if (form.payAmount && form.payPeriodStart && form.payPeriodEnd) {
        payload.payment = {
          amount: Number(form.payAmount),
          currency: form.payCurrency,
          method: form.payMethod,
          reference: form.payReference || undefined,
          periodStart: form.payPeriodStart,
          periodEnd: form.payPeriodEnd,
          notes: form.payNotes || undefined,
        };
      }

      const res = await apiPost<CreateTenantResponse>("/api/tenants", payload);
      setCreated({
        tenantId: res.id,
        tenantName: res.name,
        admin: res.initialAdmin,
        brokerPortalHost: res.brokerPortalHost,
        brokerPortalPath: res.brokerPortalPath,
        clientPortalHost: res.clientPortalHost,
        clientPortalPath: res.clientPortalPath,
        domainStatus: res.domainStatus,
        paymentId: res.paymentId,
        welcomeDraft: res.welcomeDraft ?? null,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : "Create failed");
    } finally { setBusy(false); }
  }

  // ── Success view: credentials + draft handoff ──────────────────────────
  if (created) {
    const wd = created.welcomeDraft;
    const portalLine =
      created.brokerPortalHost
        ? `https://${created.brokerPortalHost}${created.brokerPortalPath ? "/" + created.brokerPortalPath : ""}`
        : `https://${created.tenantId.toLowerCase()}.broker.avoracapital.co.in`;

    return (
      <Modal open={open} onClose={resetAndClose} title="Tenant created — Initial admin credentials">
        <div className="space-y-3">
          {wd && "draftId" in wd ? (
            <div className="rounded border border-good/40 bg-good/10 px-3 py-2 text-xs text-good">
              <div className="font-semibold mb-1">Welcome email draft prepared (id: {wd.draftId})</div>
              The draft is queued on the <span className="font-mono">Drafts</span> page — open it, review the rendered HTML,
              and send it from your own mail client. The temp password below is also embedded in the draft so you don&apos;t
              have to re-type it. This is the only time the password is shown here as a fallback.
            </div>
          ) : wd && "error" in wd ? (
            <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
              <div className="font-semibold mb-1">Welcome draft could not be created.</div>
              Reason: <span className="font-mono">{wd.error}</span>.
              Please relay the credentials below to the broker manually — this is the only time the password is shown.
            </div>
          ) : (
            <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
              <div className="font-semibold mb-1">Save this password now.</div>
              This is the only time the temporary password is shown. After this dialog closes it cannot be retrieved — only reset.
            </div>
          )}

          <CredRow label="Tenant"        value={`${created.tenantName} (${created.tenantId})`} />
          <CredRow label="Portal URL"    value={portalLine} copyable />
          {created.domainStatus !== "LIVE" && (
            <div className="rounded border border-warn/30 bg-warn/5 px-3 py-2 text-2xs text-warn">
              <strong>DNS not yet live.</strong> Until the broker&apos;s domain ({created.brokerPortalHost ?? "—"}) is verified,
              sign-in works at the fallback URL above. After they add the CNAME → <code>cname.vercel-dns.com</code> and verification
              succeeds, sign-in moves to <span className="font-mono">{created.brokerPortalHost ?? "(none configured)"}</span>.
            </div>
          )}
          <CredRow label="Admin Name"    value={created.admin.name} />
          <CredRow label="Admin Email"   value={created.admin.email} copyable />
          <CredRow label="Temp Password" value={created.admin.tempPassword} copyable mono />
          {created.paymentId && <CredRow label="Payment Recorded" value={`id: ${created.paymentId}`} />}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button" size="sm" variant="outline"
              onClick={() => {
                const text =
                  `AVORA CAPITAL broker provisioning\n` +
                  `Tenant: ${created.tenantName} (${created.tenantId})\n` +
                  `Portal: ${portalLine}\n` +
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
          Creates the tenant and its initial <span className="text-fg">BROKER_ADMIN</span> user atomically.
          A welcome <span className="text-fg">EmailDraft</span> is queued — open the Drafts page, review,
          and send manually. The broker&apos;s custom domain (e.g. <code>mpbroker.quantfx.com/appleadmin</code>)
          is captured here and bound to the broker portal. Broker ID is auto-assigned (BRK-1001, BRK-1002, …).
          Fields marked <span className="text-bad">*</span> are required.
        </div>

        <Row label="Name" required error={ve.name}>
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Halcyon Markets" />
        </Row>
        <Row label="Legal Entity" required error={ve.legalEntity}>
          <Input value={form.legalEntity} onChange={(e) => set("legalEntity", e.target.value)} placeholder="Halcyon Markets Ltd (SC)" />
        </Row>
        <Row label="Region" required>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={form.region} onChange={(e) => set("region", e.target.value)}>
            {["MEA", "APAC", "EU", "LATAM", "NA", "Global"].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Row>
        <Row label="Primary Domain" hint="Free-text display only — actual portal hosts are below">
          <Input value={form.primaryDomain} onChange={(e) => set("primaryDomain", e.target.value)} placeholder="trade.halcyonfx.com" />
        </Row>
        <Row label="Contact Phone" required error={ve.contactPhone}>
          <Input value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} placeholder="+971-50-123-4567" />
        </Row>
        <Row label="Physical Address" required error={ve.contactAddress}>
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
          <Row label="Lifecycle" required>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.lifecycle} onChange={(e) => set("lifecycle", e.target.value)}>
              {["ONBOARDING", "DRAFT", "PROVISIONING", "CONFIG_PENDING", "QA_REVIEW", "READY", "LIVE"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
        </div>

        {/* ── R3: per-broker portal hosts ────────────────────────────── */}
        <div className="mt-2 border-t border-line pt-3 text-2xs uppercase tracking-wider text-fgdim">
          Portal Domains (R3)
        </div>
        <Row label="Domain ownership" required>
          <div className="flex gap-3 text-xs text-fg">
            <label className="flex items-center gap-1">
              <input type="radio" name="own" checked={form.domainOwnership === "BROKER_OWNED"}
                onChange={() => set("domainOwnership", "BROKER_OWNED")} />
              Broker owns and manages DNS
            </label>
            <label className="flex items-center gap-1">
              <input type="radio" name="own" checked={form.domainOwnership === "AERONEX_REGISTERED"}
                onChange={() => set("domainOwnership", "AERONEX_REGISTERED")} />
              AVORA CAPITAL registers on broker&apos;s behalf
            </label>
          </div>
        </Row>
        <div className="grid grid-cols-2 gap-3">
          <Row label="Broker Portal Host" hint="e.g. mpbroker.quantfx.com" error={ve.brokerPortalHost}>
            <Input value={form.brokerPortalHost} onChange={(e) => set("brokerPortalHost", e.target.value.trim().toLowerCase())} placeholder="mpbroker.quantfx.com" />
          </Row>
          <Row label="Broker Portal Path" hint="e.g. appleadmin (slug only)" error={ve.brokerPortalPath}>
            <Input value={form.brokerPortalPath} onChange={(e) => set("brokerPortalPath", e.target.value.trim().toLowerCase())} placeholder="appleadmin" />
          </Row>
          <Row label="Client Portal Host" hint="e.g. app.quantfx.com" error={ve.clientPortalHost}>
            <Input value={form.clientPortalHost} onChange={(e) => set("clientPortalHost", e.target.value.trim().toLowerCase())} placeholder="app.quantfx.com" />
          </Row>
          <Row label="Client Portal Path" hint="e.g. clientportal (slug only)" error={ve.clientPortalPath}>
            <Input value={form.clientPortalPath} onChange={(e) => set("clientPortalPath", e.target.value.trim().toLowerCase())} placeholder="clientportal" />
          </Row>
        </div>
        <Row label="Broker Support Email" hint="Shown as the broker's branded support address" error={ve.brokerSupportEmail}>
          <Input type="email" value={form.brokerSupportEmail} onChange={(e) => set("brokerSupportEmail", e.target.value)} placeholder="support@quantfx.com" />
        </Row>

        {/* ── R4: optional payment capture ───────────────────────────── */}
        <div className="mt-2 border-t border-line pt-3 text-2xs uppercase tracking-wider text-fgdim">
          Initial Payment (optional — leave blank to record later)
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Row label="Amount" hint="numeric, e.g. 199.00">
            <Input value={form.payAmount} onChange={(e) => set("payAmount", e.target.value.replace(/[^0-9.]/g, ""))} placeholder="199.00" />
          </Row>
          <Row label="Currency">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.payCurrency} onChange={(e) => set("payCurrency", e.target.value)}>
              {["USD","EUR","GBP","AED","INR","SGD"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          <Row label="Method">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={form.payMethod} onChange={(e) => set("payMethod", e.target.value)}>
              {["BANK_TRANSFER","WIRE","CARD","CRYPTO","CASH","OTHER"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Row>
          <Row label="Reference" hint="Bank txn id / receipt no.">
            <Input value={form.payReference} onChange={(e) => set("payReference", e.target.value)} placeholder="UTR/REF#" />
          </Row>
          <Row label="Period Start" hint="YYYY-MM-DD">
            <Input type="date" value={form.payPeriodStart} onChange={(e) => set("payPeriodStart", e.target.value)} />
          </Row>
          <Row label="Period End" hint="YYYY-MM-DD">
            <Input type="date" value={form.payPeriodEnd} onChange={(e) => set("payPeriodEnd", e.target.value)} />
          </Row>
        </div>
        <Row label="Notes (optional)">
          <textarea value={form.payNotes} onChange={(e) => set("payNotes", e.target.value)} rows={2}
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg outline-none focus:border-brand-500/40"
            placeholder="Any payment-related notes the operator wants to keep" />
        </Row>

        {/* ── Initial admin ──────────────────────────────────────────── */}
        <div className="mt-2 border-t border-line pt-3 text-2xs uppercase tracking-wider text-fgdim">
          Initial Broker Admin
        </div>
        <Row label="Admin Full Name" required error={ve.adminName}>
          <Input value={form.adminName} onChange={(e) => set("adminName", e.target.value)} placeholder="Sarah Chen" />
        </Row>
        <Row label="Admin Email" required error={ve.adminEmail}>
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
