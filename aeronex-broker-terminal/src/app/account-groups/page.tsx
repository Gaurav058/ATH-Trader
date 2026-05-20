"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost, apiPatch, ApiError } from "@/lib/api-client";

type Group = {
  id: string; name: string; description: string | null;
  policy: "TRADE_ENABLED" | "READ_ONLY" | "TRADE_DISABLED" | "MARGIN_ONLY";
  maxLeverage: string | null; restriction: string | null;
  allowedSymbols?: string[];
  _count?: { accounts: number };
};

const POLICIES: Group["policy"][] = ["TRADE_ENABLED", "READ_ONLY", "TRADE_DISABLED", "MARGIN_ONLY"];

export default function Page() {
  const [groups, setGroups] = React.useState<Group[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [newName, setNewName] = React.useState("");
  const [newPolicy, setNewPolicy] = React.useState<Group["policy"]>("TRADE_ENABLED");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(() => {
    apiGet<Group[]>("/api/account-groups").then(setGroups).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const create = async () => {
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await apiPost("/api/account-groups", { name: newName.trim(), policy: newPolicy });
      setNewName("");
      load();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Create failed");
    } finally { setBusy(false); }
  };

  const setPolicy = async (id: string, policy: Group["policy"]) => {
    try {
      await apiPatch(`/api/account-groups/${id}`, { policy });
      load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Update failed"); }
  };

  // G2 (Phase 2D) — symbol-whitelist editor state. Keys are group IDs that
  // are currently being edited; values are comma-separated symbol strings.
  // The whitelist is empty-array = "all allowed", so a cleared input maps
  // to an empty array on save.
  const [editingSyms, setEditingSyms] = React.useState<Record<string, string>>({});
  const beginEditSymbols = (g: Group) =>
    setEditingSyms((m) => ({ ...m, [g.id]: (g.allowedSymbols ?? []).join(", ") }));
  const cancelEditSymbols = (id: string) =>
    setEditingSyms((m) => { const { [id]: _drop, ...rest } = m; void _drop; return rest; });
  const saveSymbols = async (id: string) => {
    const raw = editingSyms[id] ?? "";
    const list = raw.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
    try {
      await apiPatch(`/api/account-groups/${id}`, { allowedSymbols: list });
      cancelEditSymbols(id);
      load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Update failed"); }
  };

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Accounts", "Account Groups"]} title="Account Groups" actions={<Badge tone="neutral">{groups?.length ?? 0} groups</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}

      <Card>
        <CardHeader title="New Group" subtitle="Define a policy · bind accounts afterward" />
        <CardBody className="p-3 flex items-end gap-2">
          <div className="flex-1">
            <div className="text-2xs uppercase text-fgdim mb-1">Name</div>
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="VIP · Demo · Restricted" />
          </div>
          <div>
            <div className="text-2xs uppercase text-fgdim mb-1">Policy</div>
            <select className="h-8 rounded border border-line bg-ink-900 px-2 text-xs" value={newPolicy} onChange={(e) => setNewPolicy(e.target.value as Group["policy"])}>
              {POLICIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <Button onClick={create} disabled={busy || !newName.trim()}>Create</Button>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Groups" subtitle="Policy controls trading state across all bound accounts" />
        <CardBody className="p-0">
          {groups === null ? <div className="p-4 text-xs text-fgdim">Loading…</div> : groups.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No groups yet. Create one above.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr>
                  <th className="p-2 text-left">Name</th>
                  <th className="p-2 text-left">Policy</th>
                  <th className="p-2 text-right">Accounts</th>
                  <th className="p-2 text-left">Max Leverage</th>
                  <th className="p-2 text-left">Restriction</th>
                  <th className="p-2 text-left">Allowed Symbols</th>
                  <th className="p-2 text-right">Change Policy</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const isEditing = editingSyms[g.id] !== undefined;
                  const syms = g.allowedSymbols ?? [];
                  return (
                    <tr key={g.id} className="border-b border-line last:border-none">
                      <td className="p-2">{g.name}</td>
                      <td className="p-2"><Badge tone={g.policy === "TRADE_ENABLED" ? "good" : g.policy === "READ_ONLY" ? "info" : g.policy === "MARGIN_ONLY" ? "warn" : "bad"}>{g.policy}</Badge></td>
                      <td className="p-2 mono-tab text-right">{g._count?.accounts ?? 0}</td>
                      <td className="p-2 mono-tab text-fgdim">{g.maxLeverage ?? "—"}</td>
                      <td className="p-2 text-fgdim">{g.restriction ?? "—"}</td>
                      <td className="p-2">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <Input
                              value={editingSyms[g.id]}
                              onChange={(e) => setEditingSyms((m) => ({ ...m, [g.id]: e.target.value }))}
                              placeholder="EURUSD, GBPUSD · empty = all"
                              className="h-7 text-2xs"
                            />
                            <Button size="sm" variant="brand" onClick={() => saveSymbols(g.id)}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => cancelEditSymbols(g.id)}>Cancel</Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            {syms.length === 0 ? (
                              <span className="text-fgdim">all symbols</span>
                            ) : (
                              <span className="mono-tab text-fgdim">{syms.join(", ")}</span>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => beginEditSymbols(g)}>Edit</Button>
                          </div>
                        )}
                      </td>
                      <td className="p-2 text-right">
                        <select className="h-7 rounded border border-line bg-ink-900 px-2 text-2xs" value={g.policy} onChange={(e) => setPolicy(g.id, e.target.value as Group["policy"])}>
                          {POLICIES.map((p) => <option key={p} value={p}>{p}</option>)}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
