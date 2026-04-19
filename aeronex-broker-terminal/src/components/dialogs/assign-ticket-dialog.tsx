"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPatch, ApiError } from "@/lib/api-client";

const STATUSES = ["OPEN","ASSIGNED","IN_PROGRESS","WAITING","RESOLVED","APPROVED","DENIED"] as const;
type Status = typeof STATUSES[number];
const SLAS = ["ON_TRACK","DUE_SOON","BREACHED"] as const;
type Sla = typeof SLAS[number];

export function AssignTicketDialog({
  open, onClose, onSaved, ticketId, currentStatus, currentAssignee, currentSla,
}: {
  open: boolean; onClose: () => void; onSaved: () => void;
  ticketId: string; currentStatus: Status; currentAssignee: string | null; currentSla: Sla;
}) {
  const [status, setStatus] = React.useState<Status>(currentStatus);
  const [assignee, setAssignee] = React.useState(currentAssignee ?? "");
  const [sla, setSla] = React.useState<Sla>(currentSla);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setStatus(currentStatus); setAssignee(currentAssignee ?? ""); setSla(currentSla); setErr(null);
    }
  }, [open, currentStatus, currentAssignee, currentSla]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/tickets/${ticketId}`, {
        status,
        assignee: assignee.trim() === "" ? null : assignee.trim(),
        sla,
      });
      onSaved(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Update failed");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Ticket · ${ticketId}`}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Status</div>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Assignee</div>
          <Input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Engineer / team…" />
        </label>
        <label className="block text-xs text-fgdim">
          <div className="mb-1">SLA</div>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={sla} onChange={(e) => setSla(e.target.value as Sla)}>
            {SLAS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Modal>
  );
}
