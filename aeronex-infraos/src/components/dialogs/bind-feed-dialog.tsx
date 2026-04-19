"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost, ApiError } from "@/lib/api-client";
import type { FeedProvider } from "@/lib/api-types";

export function BindFeedDialog({
  open, onClose, onBound, tenantId,
}: { open: boolean; onClose: () => void; onBound: () => void; tenantId: string }) {
  const [providers, setProviders] = React.useState<FeedProvider[]>([]);
  const [providerId, setProviderId] = React.useState("");
  const [override, setOverride] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    void apiGet<FeedProvider[]>("/api/feed-providers").then((ps) => {
      setProviders(ps);
      if (ps[0]) setProviderId(ps[0].id);
    }).catch(() => {});
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiPost(`/api/tenants/${tenantId}/feed-bindings`, {
        providerId, override: override || undefined,
      });
      onBound(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Bind failed");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Bind Feed Provider">
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Feed Provider</div>
          <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
            value={providerId} onChange={(e) => setProviderId(e.target.value)}>
            {providers.map((p) => <option key={p.id} value={p.id}>{p.id} · {p.name} · {p.mode}</option>)}
          </select>
        </label>
        <label className="block text-xs text-fgdim">
          <div className="mb-1">Override (optional)</div>
          <Input value={override} onChange={(e) => setOverride(e.target.value)} placeholder="e.g. Tenant Override" />
        </label>
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy || !providerId}>{busy ? "Binding…" : "Bind"}</Button>
        </div>
      </form>
    </Modal>
  );
}
