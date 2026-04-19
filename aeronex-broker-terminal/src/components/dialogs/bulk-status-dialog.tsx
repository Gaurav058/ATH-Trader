"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { apiPost } from "@/lib/api-client";

type Props = {
  ids: string[];
  open: boolean;
  onClose: () => void;
  onDone: () => void;
};

const OPTIONS: Array<{ v: "ACTIVE" | "FROZEN" | "CLOSED"; label: string; tone: string }> = [
  { v: "ACTIVE", label: "Activate",  tone: "text-emerald-300 border-emerald-500/40" },
  { v: "FROZEN", label: "Freeze",    tone: "text-amber-300 border-amber-500/40" },
  { v: "CLOSED", label: "Close",     tone: "text-red-300 border-red-500/40" },
];

export function BulkStatusDialog({ ids, open, onClose, onDone }: Props) {
  const [status, setStatus] = useState<"ACTIVE" | "FROZEN" | "CLOSED">("FROZEN");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      const res = await apiPost<{ updated: number }>("/api/clients/bulk-status", { ids, status, reason });
      onDone();
      onClose();
      // eslint-disable-next-line no-alert
      alert(`Updated ${res.updated} clients → ${status}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bulk update failed");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Bulk status · ${ids.length} clients`}>
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap gap-2">
          {OPTIONS.map(o => (
            <button
              key={o.v}
              onClick={() => setStatus(o.v)}
              className={`rounded border px-3 py-1 text-xs ${o.tone} ${status === o.v ? "bg-ink-700" : "opacity-60 hover:opacity-100"}`}
            >{o.label}</button>
          ))}
        </div>
        <label className="block text-xs text-fgdim">
          Reason (audit trail)
          <input
            className="mt-1 w-full rounded border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
            value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. KYC expiry · compliance review"
          />
        </label>
        {error && <div className="rounded border border-red-500/40 bg-red-500/10 p-2 text-red-300">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="brand" onClick={submit} disabled={busy}>
            {busy ? "Applying…" : `Apply to ${ids.length}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
