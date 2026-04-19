"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPatch, ApiError } from "@/lib/api-client";

export function ModifySLTPDialog({
  open, onClose, onSaved, tradeId, symbol, currentSl, currentTp,
}: {
  open: boolean; onClose: () => void; onSaved: () => void;
  tradeId: string; symbol: string;
  currentSl: number | null; currentTp: number | null;
}) {
  const [sl, setSl] = React.useState(currentSl != null ? String(currentSl) : "");
  const [tp, setTp] = React.useState(currentTp != null ? String(currentTp) : "");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setSl(currentSl != null ? String(currentSl) : "");
      setTp(currentTp != null ? String(currentTp) : "");
      setErr(null);
    }
  }, [open, currentSl, currentTp]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiPatch(`/api/trades/${tradeId}`, {
        sl: sl === "" ? null : Number(sl),
        tp: tp === "" ? null : Number(tp),
      });
      onSaved(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Modify rejected");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Modify SL/TP · ${symbol}`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Stop Loss</div>
            <Input type="number" step="any" value={sl} onChange={(e) => setSl(e.target.value)} placeholder="—" />
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Take Profit</div>
            <Input type="number" step="any" value={tp} onChange={(e) => setTp(e.target.value)} placeholder="—" />
          </label>
        </div>
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Modal>
  );
}
