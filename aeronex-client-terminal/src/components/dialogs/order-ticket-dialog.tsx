"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, apiGet, ApiError } from "@/lib/api-client";
import { firstValidAccountId, normalizeAccountRows, safeLabel } from "@/lib/account-options";
import type { Account as ApiAccount } from "@/lib/api-types";

const FALLBACK_SYMBOLS = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "US30", "NAS100", "BTCUSD", "ETHUSD", "WTI"];

interface ApiSymbolItem { code: string; displayName: string }

export function OrderTicketDialog({
  open, onClose, onFilled,
}: { open: boolean; onClose: () => void; onFilled: () => void }) {
  const [accounts, setAccounts] = React.useState<ApiAccount[]>([]);
  const [symbols, setSymbols] = React.useState<string[]>(FALLBACK_SYMBOLS);
  const [accountId, setAccountId] = React.useState("");
  const [symbol, setSymbol] = React.useState("EURUSD");
  const [side, setSide] = React.useState<"BUY" | "SELL">("BUY");
  const [volume, setVolume] = React.useState("0.10");
  const [price, setPrice] = React.useState("1.0850");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const accountRows = React.useMemo(
    () => normalizeAccountRows(accounts, (a) => a.id, (a) => [a.currency, a.type]),
    [accounts]
  );

  React.useEffect(() => {
    if (!open) return;
    void apiGet<ApiAccount[]>("/api/accounts").then((a) => {
      setAccounts(a);
      setAccountId(firstValidAccountId(a, (x) => x.id));
    }).catch(() => { /* no-op */ });
    void apiGet<ApiSymbolItem[]>("/api/symbols").then((s) => {
      if (s.length) setSymbols(s.map((x) => x.code));
    }).catch(() => { /* keep fallback */ });
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiPost("/api/trades", {
        accountId,
        symbol,
        side,
        type: "MARKET",
        volume: Number(volume),
        openPrice: Number(price),
      });
      onFilled(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Order rejected");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Order">
      <form onSubmit={submit} className="space-y-3">
        <Row label="Account">
          <select
            title="Select account"
            aria-label="Select account"
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accountRows.length === 0 && <option value="">(no accounts)</option>}
            {accountRows.map((row) => (
              <option key={row.key} value={row.value} disabled={!row.hasValidId}>
                {row.displayId} · {safeLabel(row.account.currency, "USD")} · {safeLabel(row.account.type, "LIVE")}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Symbol">
          <select
            title="Select symbol"
            aria-label="Select symbol"
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={symbol} onChange={(e) => setSymbol(e.target.value)}>
            {symbols.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Row>
        <div className="grid grid-cols-2 gap-3">
          <Row label="Side">
            <div className="flex gap-1">
              <button type="button" onClick={() => setSide("BUY")}
                className={`flex-1 rounded border px-2 py-1.5 text-xs ${side === "BUY" ? "border-good/60 bg-good/10 text-good" : "border-line bg-ink-900 text-fgdim"}`}>BUY</button>
              <button type="button" onClick={() => setSide("SELL")}
                className={`flex-1 rounded border px-2 py-1.5 text-xs ${side === "SELL" ? "border-bad/60 bg-bad/10 text-bad" : "border-line bg-ink-900 text-fgdim"}`}>SELL</button>
            </div>
          </Row>
          <Row label="Volume">
            <Input type="number" step="0.01" min="0.01" value={volume} onChange={(e) => setVolume(e.target.value)} />
          </Row>
        </div>
        <Row label="Price">
          <Input type="number" step="any" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Row>

        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy || !accountId}>{busy ? "Placing…" : `Place ${side}`}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-fgdim">
      <div className="mb-1">{label}</div>
      {children}
    </label>
  );
}
