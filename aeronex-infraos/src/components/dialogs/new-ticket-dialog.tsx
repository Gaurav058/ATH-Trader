"use client";
import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError } from "@/lib/api-client";

export function NewTicketDialog({
  open, onClose, onCreated, tenantId,
}: { open: boolean; onClose: () => void; onCreated: () => void; tenantId: string }) {
  const [category, setCategory] = React.useState("Platform");
  const [module, setModule] = React.useState("InfraOS");
  const [priority, setPriority] = React.useState<"P1"|"P2"|"P3"|"P4">("P3");
  const [severity, setSeverity] = React.useState("MED");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await apiPost(`/api/tickets`, { category, module, priority, severity }, { tenantId });
      onCreated(); onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? (e.message || `API ${e.status}`) : "Create failed");
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Support Ticket">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Row label="Category"><Input value={category} onChange={(e) => setCategory(e.target.value)} /></Row>
          <Row label="Module"><Input value={module} onChange={(e) => setModule(e.target.value)} /></Row>
          <Row label="Priority">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={priority} onChange={(e) => setPriority(e.target.value as "P1"|"P2"|"P3"|"P4")}>
              {["P1","P2","P3","P4"].map((p) => <option key={p}>{p}</option>)}
            </select>
          </Row>
          <Row label="Severity">
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
              value={severity} onChange={(e) => setSeverity(e.target.value)}>
              {["LOW","MED","HIGH","CRIT"].map((s) => <option key={s}>{s}</option>)}
            </select>
          </Row>
        </div>
        {err && <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-xs text-bad">{err}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" size="sm" variant="brand" disabled={busy}>{busy ? "Creating…" : "Create"}</Button>
        </div>
      </form>
    </Modal>
  );
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs text-fgdim"><div className="mb-1">{label}</div>{children}</label>;
}
