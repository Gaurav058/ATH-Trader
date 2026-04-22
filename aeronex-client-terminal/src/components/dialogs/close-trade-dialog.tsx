"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError } from "@/lib/api-client";

export function CloseTradeDialog({
  open, onClose, onClosed, tradeId, symbol, side, volume, currentPrice, initialCloseVolume,
}: {
  open: boolean; onClose: () => void; onClosed: () => void;
  tradeId: string; symbol: string; side: "BUY" | "SELL"; volume: number; currentPrice: number;
  initialCloseVolume?: number;
}) {
  const [mode, setMode] = React.useState<"market" | "custom">("market");
  const [price, setPrice] = React.useState(String(currentPrice));
  const [closeVolume, setCloseVolume] = React.useState(String(volume));
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{ pnl: number; closePrice: number; priceSource: string; partial?: boolean; closedVolume?: number; remainingVolume?: number } | null>(null);

  React.useEffect(() => {
    if (open) { setPrice(String(currentPrice)); setCloseVolume(String(initialCloseVolume ?? volume)); setErr(null); setResult(null); setMode("market"); }
  }, [open, currentPrice, initialCloseVolume, volume]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const requestedVol = Number(closeVolume);
      if (!Number.isFinite(requestedVol) || requestedVol <= 0) throw new Error("Invalid close volume");
      if (requestedVol > volume) throw new Error("Close volume exceeds open volume");
      const body: { closePrice?: number; volume?: number } = {
        volume: requestedVol,
      };
      if (mode === "custom") body.closePrice = Number(price);
      const res = await apiPost<{ pnl: number; closePrice: number; priceSource: string; partial?: boolean; closedVolume?: number; remainingVolume?: number }>(`/api/trades/${tradeId}/close`, body);
      setResult(res);
      onClosed();
      // auto-close after showing the receipt for 800ms
      setTimeout(onClose, 900);
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Close rejected");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Close ${symbol} · ${side} ${volume}`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="flex gap-1 text-2xs">
          <button type="button"
            onClick={() => setMode("market")}
            className={"rounded border px-2 py-0.5 " + (mode === "market" ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")}>
            At market
          </button>
          <button type="button"
            onClick={() => setMode("custom")}
            className={"rounded border px-2 py-0.5 " + (mode === "custom" ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")}>
            Custom price
          </button>
        </div>
        {mode === "custom" && (
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Close Price</div>
            <Input type="number" step="any" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
        )}
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Close Volume</div>
          <Input type="number" step="0.01" min="0.01" max={String(volume)} value={closeVolume} onChange={(e) => setCloseVolume(e.target.value)} />
        </label>
        {mode === "market" && (
          <div className="rounded border border-line bg-ink-800 p-2 text-2xs text-fgdim">
            Server will mark to the live book ({side === "BUY" ? "bid" : "ask"}) at close.
          </div>
        )}

        {result && (
          <div className={"rounded border p-2 text-2xs " +
            (result.pnl >= 0 ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300")}>
            {result.partial ? "Partially closed" : "Closed"} @ {result.closePrice} ({result.priceSource}) · P/L {result.pnl >= 0 ? "+" : ""}{result.pnl.toFixed(2)}
            {typeof result.closedVolume === "number" && typeof result.remainingVolume === "number" && (
              <div className="mt-1">Closed {result.closedVolume} · Remaining {result.remainingVolume}</div>
            )}
          </div>
        )}
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>{result ? "Done" : "Cancel"}</Button>
          {!result && (
            <Button type="submit" size="sm" variant="brand" disabled={busy}>
              {busy ? "Closing…" : mode === "market" ? "Close at Market" : "Confirm Close"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
