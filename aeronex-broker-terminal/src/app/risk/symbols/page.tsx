"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, ApiError } from "@/lib/api-client";

type Symbol = {
  code: string;
  description: string;
  group: string;
  pipSize: number;
  contractSize: number;
  digits: number;
  status: string;
  tenantsMapped: number;
  health: string;
  // Extended fields for broker terminal (stored locally or via API)
  pipValue?: number;
  swapLong?: number;
  swapShort?: number;
  commission?: number;
  tradingHours?: string;
  source?: string;
};

export default function SymbolsPage() {
  const [symbols, setSymbols] = React.useState<Symbol[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [selectedSymbol, setSelectedSymbol] = React.useState<Symbol | null>(null);
  const [formData, setFormData] = React.useState<Partial<Symbol>>({});
  const [toast, setToast] = React.useState<{ msg: string; type: "good" | "bad" } | null>(null);

  const load = React.useCallback(() => {
    apiGet<Symbol[]>("/api/symbols").then(setSymbols).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const openModal = (symbol: Symbol) => {
    setSelectedSymbol(symbol);
    setFormData({
      contractSize: symbol.contractSize,
      pipSize: symbol.pipSize,
      pipValue: symbol.pipValue ?? 0.01,
      swapLong: symbol.swapLong ?? 0,
      swapShort: symbol.swapShort ?? 0,
      commission: symbol.commission ?? 0,
      tradingHours: symbol.tradingHours ?? "00:00-23:59",
      source: symbol.source ?? "",
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedSymbol(null);
    setFormData({});
  };

  const saveSettings = async () => {
    if (!selectedSymbol) return;
    try {
      const updated = await apiPatch<Record<string, unknown>>(`/api/symbols`, { code: selectedSymbol.code, ...formData });
      setSymbols((prev) =>
        prev ? prev.map((s) => s.code === selectedSymbol.code ? { ...s, ...updated } : s) : null
      );
      setToast({ msg: `Settings saved for ${selectedSymbol.code}`, type: "good" });
      setTimeout(() => setToast(null), 3000);
      closeModal();
    } catch (e) {
      setToast({ msg: e instanceof ApiError ? e.message : "Save failed", type: "bad" });
      setTimeout(() => setToast(null), 5000);
    }
  };

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!symbols) return <div className="p-4 text-fgdim">Loading…</div>;

  return (
    <div className="space-y-3 p-4">
      {toast && (
        <div className={`rounded p-2 text-xs text-center ${toast.type === "good" ? "bg-good/10 text-good" : "bg-bad/10 text-bad"}`}>
          {toast.msg}
        </div>
      )}
      <PageHeader crumbs={["Risk & Monitoring", "Symbols"]} title="Symbol Risk Parameters" />
      <Card>
        <CardHeader title="Symbols" subtitle={`${symbols.length} symbols`} />
        <CardBody className="p-0">
          {symbols.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No symbols.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr>
                  <th className="p-2 text-left">Code</th>
                  <th className="p-2 text-left">Description</th>
                  <th className="p-2 text-left">Group</th>
                  <th className="p-2 text-right">Contract Size</th>
                  <th className="p-2 text-right">Pip Size</th>
                  <th className="p-2 text-left">Status</th>
                  <th className="p-2 text-left">Health</th>
                  <th className="p-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {symbols.map((s) => (
                  <tr key={s.code} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2 mono-tab font-semibold">{s.code}</td>
                    <td className="p-2 text-fgdim">{s.description}</td>
                    <td className="p-2"><Badge tone="brand">{s.group}</Badge></td>
                    <td className="p-2 text-right mono-tab">{s.contractSize}</td>
                    <td className="p-2 text-right mono-tab">{Number(s.pipSize).toFixed(8)}</td>
                    <td className="p-2"><Badge tone={s.status === "ACTIVE" ? "good" : "warn"}>{s.status}</Badge></td>
                    <td className="p-2"><Badge tone={s.health === "HEALTHY" ? "good" : "warn"}>{s.health}</Badge></td>
                    <td className="p-2 text-center">
                      <button
                        onClick={() => openModal(s)}
                        className="text-brand-400 hover:underline text-xs"
                        title="Edit settings"
                      >
                        ⚙️
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      {modalOpen && selectedSymbol && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-ink-900 rounded border border-line p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-semibold text-fg">Edit Symbol: {selectedSymbol.code}</h2>

            <div>
              <label className="block text-xs text-fgdim mb-1">Contract Size</label>
              <input
                type="number"
                value={formData.contractSize ?? ""}
                onChange={(e) => setFormData({ ...formData, contractSize: Number(e.target.value) })}
                className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
              />
            </div>

            <div>
              <label className="block text-xs text-fgdim mb-1">Pip Size</label>
              <input
                type="number"
                step="0.00000001"
                value={formData.pipSize ?? ""}
                onChange={(e) => setFormData({ ...formData, pipSize: Number(e.target.value) })}
                className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
              />
            </div>

            <div>
              <label className="block text-xs text-fgdim mb-1">Pip Value</label>
              <input
                type="number"
                step="0.0001"
                value={formData.pipValue ?? ""}
                onChange={(e) => setFormData({ ...formData, pipValue: Number(e.target.value) })}
                className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-fgdim mb-1">Swap Long</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.swapLong ?? ""}
                  onChange={(e) => setFormData({ ...formData, swapLong: Number(e.target.value) })}
                  className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
                />
              </div>
              <div>
                <label className="block text-xs text-fgdim mb-1">Swap Short</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.swapShort ?? ""}
                  onChange={(e) => setFormData({ ...formData, swapShort: Number(e.target.value) })}
                  className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-fgdim mb-1">Commission (per lot)</label>
              <input
                type="number"
                step="0.01"
                value={formData.commission ?? ""}
                onChange={(e) => setFormData({ ...formData, commission: Number(e.target.value) })}
                className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
              />
            </div>

            <div>
              <label className="block text-xs text-fgdim mb-1">Trading Hours</label>
              <input
                type="text"
                placeholder="e.g. 00:00-23:59"
                value={formData.tradingHours ?? ""}
                onChange={(e) => setFormData({ ...formData, tradingHours: e.target.value })}
                className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
              />
            </div>

            <div>
              <label className="block text-xs text-fgdim mb-1">Source/Feed</label>
              <input
                type="text"
                placeholder="e.g. LP-01"
                value={formData.source ?? ""}
                onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                className="w-full rounded border border-line bg-ink-800 px-2 py-1 text-xs text-fg"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="brand" onClick={saveSettings}>Save</Button>
              <Button variant="outline" onClick={closeModal}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
