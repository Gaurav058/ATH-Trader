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

export function BulkCloseDialog({ ids, open, onClose, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      const res = await apiPost<{ closed: number; totalPnl: number }>(
        "/api/trades/bulk-close",
        { ids },
      );
      onDone();
      onClose();
      // eslint-disable-next-line no-alert
      alert(`Closed ${res.closed} trades · Total P/L $${res.totalPnl.toFixed(2)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bulk close failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Bulk close ${ids.length} trades`}>
      <div className="space-y-3 text-sm">
        <p className="text-fgdim">
          This will close every selected open position at the current market
          price. The action is irreversible and written to the audit log with
          CRIT severity when closing more than 25 trades.
        </p>
        {error && <div className="rounded border border-red-500/40 bg-red-500/10 p-2 text-red-300">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="brand" onClick={submit} disabled={busy || ids.length === 0}>
            {busy ? "Closing…" : `Close ${ids.length}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
