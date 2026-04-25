"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPatch, apiPost, ApiError } from "@/lib/api-client";

export function CloseTradeDialog({
  open,
  onClose,
  onClosed,
  tradeId,
  symbol,
  side,
  volume,
  openPrice,
  currentPrice,
  floatingPnl,
  currentTp,
  currentSl,
  initialCloseVolume,
  initialAction,
  partialSupported = true,
}: {
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
  tradeId: string;
  symbol: string;
  side: "BUY" | "SELL";
  volume: number;
  openPrice?: number;
  currentPrice?: number;
  floatingPnl?: number | null;
  currentTp?: number | null;
  currentSl?: number | null;
  initialCloseVolume?: number;
  initialAction?: "modify" | "close" | "partial";
  partialSupported?: boolean;
}) {
  const safeOpenPrice = Number(openPrice ?? currentPrice ?? 0);
  const safeCurrentPrice = Number(currentPrice ?? openPrice ?? 0);
  const [sl, setSl] = React.useState(currentSl != null ? String(currentSl) : "");
  const [tp, setTp] = React.useState(currentTp != null ? String(currentTp) : "");
  const [partialVolume, setPartialVolume] = React.useState(String(initialCloseVolume ?? Math.max(0.01, Number((volume / 2).toFixed(2)))));
  const [busy, setBusy] = React.useState<null | "save" | "close-full" | "partial-close">(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [ok, setOk] = React.useState<string | null>(null);
  const [confirmFullClose, setConfirmFullClose] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setSl(currentSl != null ? String(currentSl) : "");
    setTp(currentTp != null ? String(currentTp) : "");
    setPartialVolume(String(initialCloseVolume ?? Math.max(0.01, Number((volume / 2).toFixed(2)))));
    setConfirmFullClose(initialAction === "close");
    setErr(null);
    setOk(null);
  }, [open, currentSl, currentTp, initialCloseVolume, initialAction, volume]);

  const parsedPartialVolume = Number(partialVolume);
  const partialError = !Number.isFinite(parsedPartialVolume)
    ? "Enter a valid partial close size"
    : parsedPartialVolume <= 0
    ? "Partial close must be greater than 0"
    : parsedPartialVolume >= volume
    ? "Partial close must be less than current volume"
    : null;

  async function saveChanges() {
    setBusy("save");
    setErr(null);
    setOk(null);
    try {
      await apiPatch(`/api/trades/${tradeId}`, {
        sl: sl === "" ? null : Number(sl),
        tp: tp === "" ? null : Number(tp),
      });
      setOk("TP/SL saved.");
      onClosed();
    } catch (error) {
      setErr(error instanceof ApiError ? (error.message || `API ${error.status}`) : "Modify rejected");
    } finally {
      setBusy(null);
    }
  }

  async function closeFull() {
    setBusy("close-full");
    setErr(null);
    setOk(null);
    try {
      const res = await apiPost<{ pnl: number }>(`/api/trades/${tradeId}/close`, { volume });
      setOk(`Position closed. P/L ${res.pnl >= 0 ? "+" : ""}${res.pnl.toFixed(2)}`);
      onClosed();
      setTimeout(onClose, 800);
    } catch (error) {
      setErr(error instanceof ApiError ? (error.message || `API ${error.status}`) : "Close rejected");
    } finally {
      setBusy(null);
    }
  }

  async function partialClose() {
    if (!partialSupported) return;
    if (partialError) {
      setErr(partialError);
      return;
    }
    setBusy("partial-close");
    setErr(null);
    setOk(null);
    try {
      const res = await apiPost<{ pnl: number; closedVolume?: number; remainingVolume?: number }>(`/api/trades/${tradeId}/close`, {
        volume: parsedPartialVolume,
      });
      setOk(
        `Partial close executed${typeof res.remainingVolume === "number" ? ` · Remaining ${res.remainingVolume.toFixed(2)}` : ""}.`
      );
      onClosed();
      setTimeout(onClose, 800);
    } catch (error) {
      setErr(error instanceof ApiError ? (error.message || `API ${error.status}`) : "Partial close rejected");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Manage Position · ${symbol}`} width={460}>
      <div className="space-y-3">
        <div className="rounded border border-line bg-ink-800 px-3 py-2.5 text-xs text-fgdim">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-fg">{symbol} · {side}</span>
            <span className="mono-tab">Ticket {tradeId}</span>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-2xs">
            <span>Volume {Number(volume).toFixed(2)}</span>
            <span>Open {safeOpenPrice.toFixed(5)}</span>
            <span>Market {safeCurrentPrice.toFixed(5)}</span>
            <span>TP {currentTp != null ? Number(currentTp).toFixed(5) : "—"}</span>
            <span>SL {currentSl != null ? Number(currentSl).toFixed(5) : "—"}</span>
            <span
              className="font-semibold"
              style={{ color: Number(floatingPnl ?? 0) >= 0 ? "var(--buy)" : "var(--sell)" }}
            >
              P/L {floatingPnl == null ? "—" : `${floatingPnl >= 0 ? "+" : ""}${Number(floatingPnl).toFixed(2)}`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Take Profit</div>
            <Input type="number" step="any" value={tp} onChange={(e) => setTp(e.target.value)} placeholder="—" />
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Stop Loss</div>
            <Input type="number" step="any" value={sl} onChange={(e) => setSl(e.target.value)} placeholder="—" />
          </label>
        </div>

        <div className="grid grid-cols-[1fr_auto] items-end gap-2 rounded border border-line bg-ink-800 px-3 py-2">
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Partial Close Size</div>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              max={String(Math.max(volume - 0.01, 0.01))}
              value={partialVolume}
              onChange={(e) => setPartialVolume(e.target.value)}
            />
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={partialClose}
            disabled={!partialSupported || !!partialError || busy !== null}
          >
            {busy === "partial-close" ? "Closing…" : "Partial Close"}
          </Button>
        </div>
        {!partialSupported && (
          <div className="rounded border border-line bg-ink-800 px-2 py-1.5 text-xs text-fgdim">
            Partial close is not available on this route.
          </div>
        )}
        {partialSupported && partialError && (
          <div className="rounded border border-warn/40 bg-warn/10 px-2 py-1.5 text-xs text-warn">
            {partialError}
          </div>
        )}

        {ok && <div className="rounded border border-good/30 bg-good/10 px-2 py-1.5 text-xs text-good">{ok}</div>}
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}

        <div className="flex justify-between gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={saveChanges}
            disabled={busy !== null}
          >
            {busy === "save" ? "Saving…" : "Save Changes"}
          </Button>

          {!confirmFullClose ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setConfirmFullClose(true)}
              className="border-bad/40 bg-bad/10 text-bad hover:bg-bad/20"
              disabled={busy !== null}
            >
              Close Full
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={closeFull}
              className="border-bad/60 bg-bad/15 text-bad hover:bg-bad/25"
              disabled={busy !== null}
            >
              {busy === "close-full" ? "Closing…" : "Confirm Close Full"}
            </Button>
          )}
        </div>

        <div className="flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}
