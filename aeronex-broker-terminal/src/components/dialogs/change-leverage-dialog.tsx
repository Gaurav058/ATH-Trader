"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { apiPatch, ApiError } from "@/lib/api-client";

const LEVERAGES = ["1:1", "1:10", "1:25", "1:50", "1:100", "1:200", "1:400", "1:500"];
const STATUSES = ["ACTIVE", "READ_ONLY", "FROZEN", "CLOSED"] as const;
type AccountStatus = typeof STATUSES[number];

export function ChangeLeverageDialog({
  open, onClose, onSaved, accountId, currentLeverage, currentStatus,
}: {
  open: boolean; onClose: () => void; onSaved: () => void;
  accountId: string; currentLeverage: string; currentStatus: AccountStatus;
}) {
  const [leverage, setLeverage] = React.useState(currentLeverage);
  const [status, setStatus] = React.useState<AccountStatus>(currentStatus);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) { setLeverage(currentLeverage); setStatus(currentStatus); setErr(null); }
  }, [open, currentLeverage, currentStatus]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const patch: Record<string, unknown> = {};
      if (leverage !== currentLeverage) patch.leverage = leverage;
      if (status !== currentStatus) patch.status = status;
      if (Object.keys(patch).length === 0) { onClose(); return; }
      await apiPatch(`/api/accounts/${accountId}`, patch);
      onSaved(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Update rejected");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Account · ${accountId}`}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Leverage</div>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={leverage} onChange={(e) => setLeverage(e.target.value)}>
            {LEVERAGES.map((l) => <option key={l}>{l}</option>)}
          </select>
        </label>
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Status</div>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={status} onChange={(e) => setStatus(e.target.value as AccountStatus)}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Saving…" : "Apply"}</Button>
        </div>
      </form>
    </Modal>
  );
}
