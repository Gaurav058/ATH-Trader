"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import type { LiquidityProvider } from "@/lib/api-types";

const POLICIES = [
  "A-Book Pass-through",
  "B-Book Internalised",
  "Hybrid",
  "VIP",
  "STP Aggregated",
];

export function BindLPDialog({
  open, onClose, onBound, tenantId, initialLpId, initialPolicy,
}: {
  open: boolean; onClose: () => void; onBound: () => void;
  tenantId: string; initialLpId?: string; initialPolicy?: string;
}) {
  const [lps, setLps] = React.useState<LiquidityProvider[]>([]);
  const [lpId, setLpId] = React.useState(initialLpId ?? "");
  const [routePolicy, setRoutePolicy] = React.useState(initialPolicy ?? POLICIES[0]);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    void apiGet<LiquidityProvider[]>("/api/lps").then((ls) => {
      setLps(ls);
      if (!initialLpId && ls[0]) setLpId(ls[0].id);
    }).catch(() => {});
  }, [open, initialLpId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiPost(`/api/tenants/${tenantId}/lp-bindings`, { lpId, routePolicy });
      onBound(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Bind failed");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={initialLpId ? "Update LP Route Policy" : "Bind Liquidity Provider"}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Liquidity Provider</div>
          <select disabled={!!initialLpId}
            className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg disabled:opacity-60"
            value={lpId} onChange={(e) => setLpId(e.target.value)}>
            {lps.map((l) => <option key={l.id} value={l.id}>{l.id} · {l.name} · {l.bridge}</option>)}
          </select>
        </label>
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Route Policy</div>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={routePolicy} onChange={(e) => setRoutePolicy(e.target.value)}>
            {POLICIES.map((p) => <option key={p}>{p}</option>)}
            {!POLICIES.includes(routePolicy) && <option>{routePolicy}</option>}
          </select>
        </label>
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Custom policy (optional)</div>
          <Input value={routePolicy} onChange={(e) => setRoutePolicy(e.target.value)} />
        </label>
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy || !lpId}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </form>
    </Modal>
  );
}
