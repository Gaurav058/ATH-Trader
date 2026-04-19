"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { symbols as mockSymbols } from "@/lib/mock-data";
import { useShell } from "@/components/shell/shell-context";
import type { SymbolMaster } from "@/types";
import { Tags, LineChart, Plus, Settings2 } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { apiPost, apiPatch, ApiError } from "@/lib/api-client";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { toSymbol } from "@/lib/adapters";

type ApiSym = {
  code: string; description: string; group: SymbolMaster["group"];
  pipSize: number; contractSize: number; digits: number;
  tenantsMapped: number; health: SymbolMaster["health"];
};

export default function Page() {
  const { openEntity } = useShell();
  const { data, refresh } = useApi<ApiSym[]>("/api/symbols");
  const symbols: SymbolMaster[] = data ? data.map(toSymbol) : mockSymbols;
  const [flash, setFlash] = React.useState<string | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [symForm, setSymForm] = React.useState({ code: "", description: "", group: "FX" as string, pipSize: 0.0001, contractSize: 100000, digits: 5 });
  const [editSym, setEditSym] = React.useState<(SymbolMaster & { id?: string }) | null>(null);
  const [editForm, setEditForm] = React.useState({ description: "", group: "FX", pipSize: 0.0001, contractSize: 100000, digits: 5, status: "ACTIVE" });
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);
  React.useEffect(() => {
    if (editSym) {
      setEditForm({
        description: editSym.description ?? "",
        group: editSym.group ?? "FX",
        pipSize: editSym.pipSize ?? 0.0001,
        contractSize: editSym.contractSize ?? 100000,
        digits: editSym.digits ?? 5,
        status: editSym.status ?? "ACTIVE",
      });
    }
  }, [editSym]);

  const columns: Column<SymbolMaster & { id?: string }>[] = [
    { key: "code",  header: "Code", render: (s) => <span className="mono-tab font-semibold">{s.code}</span> },
    { key: "desc",  header: "Description", render: (s) => <span>{s.description}</span> },
    { key: "group", header: "Group", render: (s) => <Badge tone="info">{s.group}</Badge> },
    { key: "pip",   header: "Pip", align: "right", render: (s) => <span className="mono-tab">{s.pipSize}</span> },
    { key: "csz",   header: "Contract", align: "right", render: (s) => <span className="mono-tab">{s.contractSize.toLocaleString()}</span> },
    { key: "dig",   header: "Digits", align: "right", render: (s) => <span className="mono-tab">{s.digits}</span> },
    { key: "map",   header: "Tenants", align: "right", render: (s) => <span className="mono-tab">{s.tenantsMapped}</span> },
    { key: "hlth",  header: "Health", render: (s) => <Badge tone={s.health === "HEALTHY" ? "good" : s.health === "DELAYED" ? "warn" : "bad"}>{String(s.health).replace("_"," ")}</Badge> },
    { key: "stat",  header: "Status", render: (s) => <Badge tone={s.status === "ACTIVE" ? "good" : "warn"}>{s.status}</Badge> },
    { key: "actions", header: "", align: "right" as const, render: (s: SymbolMaster & { id?: string }) => (
      <button
        onClick={(e) => { e.stopPropagation(); setEditSym(s); }}
        className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors"
        title="Symbol Settings"
      >
        <Settings2 className="h-3.5 w-3.5" />
      </button>
    ) },
  ];

  const rows = symbols.map((s) => ({ ...s, id: s.code }));

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Trading Infrastructure","Symbol Management"]}
        title="Symbol Management"
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => openEntity({ kind: "symbol", code: "chart-profiles" })}><LineChart className="mr-1 h-3 w-3" /> Chart Profiles</Button>
            <Button size="sm" variant="brand" onClick={() => { setAddOpen(true); setSymForm({ code: "", description: "", group: "FX", pipSize: 0.0001, contractSize: 100000, digits: 5 }); }}><Plus className="mr-1 h-3 w-3" /> Add Symbol</Button>
          </div>
        }
      />

      {addOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60">
          <div className="w-96 rounded border border-line bg-ink-800 p-4 shadow-2xl">
            <div className="text-sm font-semibold">Add Symbol</div>
            <div className="mt-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-2xs uppercase tracking-wider text-fgdim">Code</label>
                  <input value={symForm.code} onChange={e => setSymForm(p => ({ ...p, code: e.target.value.toUpperCase() }))} placeholder="AUDNZD" className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
                </div>
                <div>
                  <label className="text-2xs uppercase tracking-wider text-fgdim">Group</label>
                  <select value={symForm.group} onChange={e => setSymForm(p => ({ ...p, group: e.target.value }))} className="mt-1 w-full rounded border border-line bg-ink-800 p-2 text-xs focus:outline-none">
                    {["FX","METALS","INDICES","CRYPTO","COMMODITIES","EQUITY"].map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-2xs uppercase tracking-wider text-fgdim">Description</label>
                <input value={symForm.description} onChange={e => setSymForm(p => ({ ...p, description: e.target.value }))} placeholder="AUD vs NZD" className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-2xs uppercase tracking-wider text-fgdim">Pip Size</label>
                  <input type="number" step="any" value={symForm.pipSize} onChange={e => setSymForm(p => ({ ...p, pipSize: +e.target.value }))} className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
                </div>
                <div>
                  <label className="text-2xs uppercase tracking-wider text-fgdim">Contract</label>
                  <input type="number" value={symForm.contractSize} onChange={e => setSymForm(p => ({ ...p, contractSize: +e.target.value }))} className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
                </div>
                <div>
                  <label className="text-2xs uppercase tracking-wider text-fgdim">Digits</label>
                  <input type="number" value={symForm.digits} onChange={e => setSymForm(p => ({ ...p, digits: +e.target.value }))} className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
                </div>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button size="sm" variant="brand" disabled={!symForm.code.trim() || !symForm.description.trim()} onClick={async () => {
                try {
                  await apiPost("/api/symbols", symForm);
                  setFlash(`Symbol ${symForm.code} created`); setAddOpen(false); refresh();
                } catch (err: unknown) { setFlash(err instanceof Error ? err.message : "Failed to create symbol"); }
              }}>Create</Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!editSym} onClose={() => setEditSym(null)} title={`Symbol Settings — ${editSym?.code ?? ""}`} width={480}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!editSym) return;
          try {
            await apiPatch(`/api/symbols/${editSym.code}`, editForm);
            setFlash(`Settings saved for ${editSym.code}`);
            setEditSym(null);
            refresh();
          } catch (err) {
            setFlash(err instanceof ApiError ? err.message : "Failed to save symbol settings");
          }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Symbol Code</div>
            <Input value={editSym?.code ?? ""} disabled className="opacity-60" />
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Description</div>
            <Input value={editForm.description} onChange={(e) => setEditForm(f => ({ ...f, description: e.target.value }))} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Group</div>
              <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={editForm.group} onChange={(e) => setEditForm(f => ({ ...f, group: e.target.value }))}>
                {["FX", "METALS", "INDICES", "CRYPTO", "COMMODITIES", "EQUITY"].map(g => <option key={g}>{g}</option>)}
              </select>
            </label>
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Status</div>
              <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={editForm.status} onChange={(e) => setEditForm(f => ({ ...f, status: e.target.value }))}>
                {["ACTIVE", "DISABLED", "PENDING"].map(s => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Pip Size</div>
              <input type="number" step="any" value={editForm.pipSize} onChange={(e) => setEditForm(f => ({ ...f, pipSize: +e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Contract Size</div>
              <input type="number" value={editForm.contractSize} onChange={(e) => setEditForm(f => ({ ...f, contractSize: +e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Digits</div>
              <input type="number" value={editForm.digits} onChange={(e) => setEditForm(f => ({ ...f, digits: +e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditSym(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Settings</Button>
          </div>
        </form>
      </Modal>

      <div className="grid gap-3 lg:grid-cols-4">
        <Tile label="Master Symbols" value={symbols.length} />
        <Tile label="Healthy"        value={symbols.filter(s => s.health === "HEALTHY").length} tone="good" />
        <Tile label="Delayed"        value={symbols.filter(s => s.health === "DELAYED").length} tone="warn" />
        <Tile label="Conflicts / Missing" value={symbols.filter(s => ["MAPPING_CONFLICT","FEED_MISSING","CHART_MISSING"].includes(s.health)).length} tone="bad" />
      </div>

      <Card>
        <CardHeader title="Master Catalog" right={<Badge tone="info">Tenant Mapping · Chart Profiles · Symbol Health</Badge>} />
        <CardBody>
          <DataGrid rows={rows} columns={columns} onRowClick={(s) => openEntity({ kind: "symbol", code: s.code })} />
        </CardBody>
      </Card>
    </div>
  );
}
function Tile({ label, value, tone }: { label: string; value: number | string; tone?: "good"|"warn"|"bad" }) {
  return (
    <Card>
      <CardBody className="flex items-center justify-between">
        <div>
          <div className="text-2xs uppercase tracking-wider text-fgdim">{label}</div>
          <div className="mono-tab text-xl">{value}</div>
        </div>
        {tone && <Badge tone={tone}>{tone.toUpperCase()}</Badge>}
      </CardBody>
    </Card>
  );
}
