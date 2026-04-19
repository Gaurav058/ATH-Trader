"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPatch } from "@/lib/api-client";

type Policy = {
  id: string; name: string;
  marginCallLevel: number; stopOutLevel: number;
  autoLiquidate: boolean; autoFreezeOnBreach: boolean;
  riskNotes: string | null;
};

export default function RiskPolicyPage() {
  const [policy, setPolicy] = React.useState<Policy | null>(null);
  const [draft, setDraft]   = React.useState<Partial<Policy>>({});
  const [busy, setBusy]     = React.useState(false);
  const [err, setErr]       = React.useState<string | null>(null);
  const [msg, setMsg]       = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try { const p = await apiGet<Policy>("/api/risk/policy"); setPolicy(p); setDraft(p); }
    catch (e) { setErr(e instanceof Error ? e.message : "Load failed"); }
  }, []);
  React.useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!policy) return;
    setBusy(true); setErr(null); setMsg(null);
    try {
      const next = await apiPatch<Policy>("/api/risk/policy", {
        marginCallLevel:    draft.marginCallLevel,
        stopOutLevel:       draft.stopOutLevel,
        autoLiquidate:      draft.autoLiquidate,
        autoFreezeOnBreach: draft.autoFreezeOnBreach,
        riskNotes:          draft.riskNotes ?? null,
      });
      setPolicy({ ...policy, ...next });
      setMsg("Saved. Audit entry written.");
    } catch (e) { setErr(e instanceof Error ? e.message : "Save failed"); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <PageHeader crumbs={["Risk", "Policy Engine"]} title="Risk Policy Engine" />
      <Card>
        <CardHeader title="Margin Call & Stop-Out Thresholds" right={policy ? <Badge tone="info">{policy.name}</Badge> : null} />
        <CardBody className="space-y-4">
          {err && <div className="rounded border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-300">{err}</div>}
          {msg && <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2 text-xs text-emerald-300">{msg}</div>}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-fgdim">
              Margin Call Level (%)
              <Input
                type="number" min={10} max={500}
                value={draft.marginCallLevel ?? ""}
                onChange={(e) => setDraft(d => ({ ...d, marginCallLevel: Number(e.target.value) }))}
              />
            </label>
            <label className="text-xs text-fgdim">
              Stop-Out Level (%)
              <Input
                type="number" min={5} max={400}
                value={draft.stopOutLevel ?? ""}
                onChange={(e) => setDraft(d => ({ ...d, stopOutLevel: Number(e.target.value) }))}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2 rounded border border-line bg-ink-800 p-3">
              <input
                type="checkbox"
                checked={draft.autoLiquidate ?? false}
                onChange={(e) => setDraft(d => ({ ...d, autoLiquidate: e.target.checked }))}
              />
              <span>
                <div className="text-sm">Auto-Liquidate at Stop-Out</div>
                <div className="text-2xs text-fgdim">Forcibly closes positions without manual confirmation. Writes CRIT audit.</div>
              </span>
            </label>
            <label className="flex items-center gap-2 rounded border border-line bg-ink-800 p-3">
              <input
                type="checkbox"
                checked={draft.autoFreezeOnBreach ?? false}
                onChange={(e) => setDraft(d => ({ ...d, autoFreezeOnBreach: e.target.checked }))}
              />
              <span>
                <div className="text-sm">Auto-Freeze Accounts on Breach</div>
                <div className="text-2xs text-fgdim">Moves accounts to READ_ONLY when the margin-call line is crossed.</div>
              </span>
            </label>
          </div>
          <label className="block text-xs text-fgdim">
            Notes
            <textarea
              className="mt-1 w-full rounded border border-line bg-ink-800 p-2 text-sm"
              rows={3}
              value={draft.riskNotes ?? ""}
              onChange={(e) => setDraft(d => ({ ...d, riskNotes: e.target.value }))}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => policy && setDraft(policy)} disabled={busy}>Reset</Button>
            <Button variant="brand" onClick={save} disabled={busy || !policy}>
              {busy ? "Saving…" : "Save policy"}
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
