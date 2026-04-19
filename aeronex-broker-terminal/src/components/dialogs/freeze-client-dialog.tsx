"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPatch, ApiError } from "@/lib/api-client";

type ClientStatus = "ACTIVE" | "FROZEN" | "CLOSED";

export function FreezeClientDialog({
  open, onClose, onSaved, clientId, currentStatus,
}: {
  open: boolean; onClose: () => void; onSaved: () => void;
  clientId: string; currentStatus: ClientStatus;
}) {
  const [status, setStatus] = React.useState<ClientStatus>(currentStatus);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => { if (open) { setStatus(currentStatus); setReason(""); setErr(null); } }, [open, currentStatus]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/clients/${clientId}`, { status, reason: reason || undefined });
      onSaved(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Update rejected");
    } finally { setBusy(false); }
  }

  const options: ClientStatus[] = ["ACTIVE", "FROZEN", "CLOSED"];
  return (
    <Modal open={open} onClose={onClose} title={`Client Status · ${clientId}`}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-xs text-fgdim">
          <div className="mb-1">New Status</div>
          <div className="flex gap-1">
            {options.map((s) => (
              <button key={s} type="button" onClick={() => setStatus(s)}
                className={`flex-1 rounded border px-2 py-1.5 text-xs ${status === s
                  ? s === "ACTIVE" ? "border-good/60 bg-good/10 text-good"
                    : s === "FROZEN" ? "border-bad/60 bg-bad/10 text-bad"
                    : "border-warn/60 bg-warn/10 text-warn"
                  : "border-line bg-ink-900 text-fgdim"}`}>{s}</button>
            ))}
          </div>
        </label>
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Reason (audit log)</div>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional justification…" />
        </label>
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy || status === currentStatus}>{busy ? "Saving…" : "Apply"}</Button>
        </div>
      </form>
    </Modal>
  );
}
