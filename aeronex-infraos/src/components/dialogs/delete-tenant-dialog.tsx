"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { apiPost, ApiError } from "@/lib/api-client";
import type { BrokerTenant } from "@/types";

type DeleteRequestResponse = {
  ok: boolean;
  tenantId: string;
  expiresAt: string;
  deliveredTo: string | null;
  error: string | null;
};

/**
 * Two-step delete dialog (step 1 of 2).
 * ─────────────────────────────────────
 * The operator captures a free-text REASON, then we POST to
 * /api/tenants/[id]/delete-request — which emails the platform super-admin
 * a signed confirmation link. The tenant is NOT deleted from this dialog.
 *
 * Visual language: red header band + warning banner to make the destructive
 * nature obvious. Operator MUST type the broker ID to enable Submit (a
 * lightweight Slack-style "are you sure?" gate that catches misclicks but
 * doesn't pretend to be the actual auth gate — that's the email confirm).
 */
export function DeleteTenantDialog({
  open, onClose, tenant, onRequested,
}: {
  open: boolean;
  onClose: () => void;
  tenant: BrokerTenant | null;
  onRequested: () => void;
}) {
  const [reason, setReason] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<DeleteRequestResponse | null>(null);

  React.useEffect(() => {
    if (!open) {
      setReason(""); setConfirm(""); setError(null); setResult(null); setBusy(false);
    }
  }, [open]);

  if (!tenant) return null;

  const idMatches = confirm.trim().toUpperCase() === tenant.id.toUpperCase();
  const reasonOk = reason.trim().length >= 8;
  const canSubmit = idMatches && reasonOk && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setBusy(true); setError(null);
    try {
      const res = await apiPost<DeleteRequestResponse>(
        `/api/tenants/${encodeURIComponent(tenant.id)}/delete-request`,
        { reason },
      );
      setResult(res);
      onRequested();
    } catch (err) {
      setError(err instanceof ApiError ? (err.message || `API ${err.status}`) : "Delete request failed");
    } finally {
      setBusy(false);
    }
  }

  // ── Success view ────────────────────────────────────────────────────────
  if (result) {
    const expiresAt = new Date(result.expiresAt);
    return (
      <Modal open={open} onClose={onClose} title={`Delete request submitted — ${tenant.id}`}>
        <div className="space-y-3 text-sm">
          {result.ok ? (
            <>
              <div className="rounded border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
                <div className="font-semibold mb-1">Confirmation email sent.</div>
                A signed link has been sent to{" "}
                <span className="font-mono">{result.deliveredTo}</span>.
                The platform super-admin must click that link to actually delete this tenant.
                The link expires at <span className="font-mono">{expiresAt.toISOString().slice(0,16).replace("T"," ")} UTC</span>.
              </div>
              <div className="text-xs text-fgdim">
                Until the super-admin confirms, the tenant remains fully operational. You can
                cancel by requesting deletion again (the latest request always wins).
              </div>
            </>
          ) : (
            <>
              <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
                <div className="font-semibold mb-1">Email could NOT be sent.</div>
                {result.error ?? "Unknown error"}
              </div>
              <div className="text-xs text-fgdim">
                The delete request was recorded and audited, but no confirmation email was
                delivered. The tenant has NOT been deleted. Check SMTP_FALLBACK_* and
                PLATFORM_SUPERADMIN_EMAIL env vars in Vercel, then try again.
              </div>
            </>
          )}
          <div className="flex justify-end pt-2">
            <Button type="button" size="sm" variant="brand" onClick={onClose}>Close</Button>
          </div>
        </div>
      </Modal>
    );
  }

  // ── Form view ───────────────────────────────────────────────────────────
  return (
    <Modal open={open} onClose={onClose} title={`Delete tenant — ${tenant.name}`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="rounded border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad">
          <div className="font-semibold mb-1">This will permanently delete everything for this broker.</div>
          Tenant, broker staff users, clients, accounts, trades, invoices, support tickets,
          notices, branding, SMTP config, feed/LP bindings, pricing, and PSP configuration
          will be removed. Audit log entries are preserved with the tenant reference set to null.
        </div>

        <div className="rounded border border-line bg-ink-900/60 px-3 py-2 text-2xs text-fgdim">
          <div className="flex justify-between"><span>Broker ID</span><span className="font-mono text-fg">{tenant.id}</span></div>
          <div className="flex justify-between"><span>Legal Entity</span><span className="text-fg">{tenant.legalEntity}</span></div>
          <div className="flex justify-between"><span>Environment</span><span className="text-fg">{tenant.environment}</span></div>
          <div className="flex justify-between"><span>Lifecycle</span><span className="text-fg">{tenant.lifecycle}</span></div>
        </div>

        <label className="block text-xs text-fgdim">
          <div className="mb-1 flex items-center gap-1">
            <span>Reason for deletion</span>
            <span className="text-bad">*</span>
            <span className="ml-1 text-2xs text-fgdim/70">— captured in audit log and shown in confirmation email</span>
          </div>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Broker terminated contract, regulatory shutdown, test tenant cleanup…"
            rows={3}
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg outline-none focus:border-bad/40"
          />
          {reason && !reasonOk && <div className="mt-1 text-2xs text-bad">At least 8 characters</div>}
        </label>

        <label className="block text-xs text-fgdim">
          <div className="mb-1 flex items-center gap-1">
            <span>Type the Broker ID to confirm</span>
            <span className="text-bad">*</span>
          </div>
          <input
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={tenant.id}
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm font-mono text-fg outline-none focus:border-bad/40"
            autoComplete="off"
            spellCheck={false}
          />
          {confirm && !idMatches && <div className="mt-1 text-2xs text-bad">Must match exactly: {tenant.id}</div>}
        </label>

        {error && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={!canSubmit}>
            {busy ? "Submitting…" : "Send confirmation email"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
