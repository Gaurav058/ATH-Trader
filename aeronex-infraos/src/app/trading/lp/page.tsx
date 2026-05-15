"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { useShell } from "@/components/shell/shell-context";
import type { LiquidityProvider } from "@/types";
import { Waves, Route, Settings2 } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { apiPost, apiPatch, apiDelete, ApiError } from "@/lib/api-client";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { toLP } from "@/lib/adapters";
import type { LiquidityProvider as ApiLP, LpConnectionTestResult } from "@/lib/api-types";
import { SYNTHETIC_PANELS_HIDDEN, syntheticPanelNotice } from "@/lib/public-prod";
import { CredentialPanel } from "@/components/credentials/credential-panel";
import { LpRuntimeConfigEditor } from "@/components/lp/runtime-config-editor";
import { CapabilityFlagsEditor } from "@/components/governance/capability-flags-editor";

// Known LP adapter keys (forward-looking — no registry yet, so this is a hint
// list only; the CredentialPanel falls back to free-text input when the field
// is unrecognised).
const LP_PROVIDER_KEY_OPTIONS = ["fastforex", "fix-onezero", "fix-citadel", "fix-truefx", "fix-lmax", "rest-generic"];

export default function Page() {
  const { openEntity } = useShell();
  const { data, refresh } = useApi<ApiLP[]>("/api/lps");
  const lps: LiquidityProvider[] = data ? data.map(toLP) : [];
  const [flash, setFlash] = React.useState<string | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [lpForm, setLpForm] = React.useState({ id: "", name: "", region: "Global", bridge: "FIX_4_4" as string });
  // Optional governance fields captured at create-time. Empty strings = unset.
  // `runtimeConfig` and `capabilityFlags` are raw JSON text and parsed at submit.
  const [lpFormGov, setLpFormGov] = React.useState({
    providerKey: "",
    credentialRef: "",
    runtimeConfigJson: "",
    capabilityFlagsJson: "",
  });
  const [govExpanded, setGovExpanded] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [editLP, setEditLP] = React.useState<LiquidityProvider | null>(null);
  const [editForm, setEditForm] = React.useState({ name: "", region: "Global", bridge: "FIX_4_4", spreadThreshold: "2.5", rejectThreshold: "5", slippageLimit: "10", failoverPriority: "1" });
  // Optimistic enable/disable overrides keyed by LP id. Cleared after refresh.
  const [optimisticLP, setOptimisticLP] = React.useState<Record<string, boolean>>({});
  const [deletingLP, setDeletingLP] = React.useState<string | null>(null);
  const [hideDisabledLP, setHideDisabledLP] = React.useState(false);
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);

  // Apply optimistic overrides on top of server data so toggles flip instantly.
  const lpsWithOptimistic = lps.map((l) =>
    l.id in optimisticLP ? { ...l, enabled: optimisticLP[l.id] } : l,
  );
  const disabledCount = lpsWithOptimistic.filter((l) => l.enabled === false).length;
  const visibleLPs = hideDisabledLP
    ? lpsWithOptimistic.filter((l) => l.enabled !== false)
    : lpsWithOptimistic;

  async function toggleLPEnabled(l: LiquidityProvider) {
    const next = l.enabled === false; // if currently disabled, enable
    setOptimisticLP((prev) => ({ ...prev, [l.id]: next }));
    try {
      await apiPatch(`/api/lps/${l.id}`, { enabled: next });
      setFlash(`${l.name} ${next ? "enabled" : "disabled"}`);
      refresh();
      setOptimisticLP((prev) => {
        const n = { ...prev };
        delete n[l.id];
        return n;
      });
    } catch (err) {
      setOptimisticLP((prev) => {
        const n = { ...prev };
        delete n[l.id];
        return n;
      });
      setFlash(err instanceof ApiError ? err.message : `Failed to ${next ? "enable" : "disable"} ${l.name}`);
    }
  }

  async function deleteLP(l: LiquidityProvider) {
    const confirmed = typeof window !== "undefined"
      ? window.confirm(`Delete LP "${l.name}" (${l.id})?\n\nThis is permanent. It will fail if there are active tenant bindings — remove those first.`)
      : false;
    if (!confirmed) return;
    setDeletingLP(l.id);
    try {
      await apiDelete(`/api/lps/${l.id}`);
      setFlash(`Deleted LP ${l.name}`);
      if (editLP?.id === l.id) setEditLP(null);
      refresh();
    } catch (err) {
      setFlash(err instanceof ApiError ? err.message : `Failed to delete ${l.name}`);
    } finally {
      setDeletingLP(null);
    }
  }

  React.useEffect(() => {
    if (editLP) {
      setEditForm({
        name: editLP.name ?? "",
        region: editLP.region ?? "Global",
        bridge: editLP.bridge ?? "FIX_4_4",
        spreadThreshold: String(editLP.avgSpread ?? "2.5"),
        rejectThreshold: String(editLP.rejectRate ?? "5"),
        slippageLimit: String(editLP.slippageBps ?? "10"),
        failoverPriority: "1",
      });
    }
  }, [editLP]);

  const columns: Column<LiquidityProvider>[] = [
    { key: "name",    header: "LP",        render: (l) => (
      <div><div className="font-medium">{l.name}</div><div className="text-2xs text-fgdim">{l.id} · {l.region}</div></div>
    )},
    { key: "bridge",  header: "Bridge",    render: (l) => <Badge tone="info">{l.bridge}</Badge> },
    { key: "env",     header: "Env",       render: (l) => <Badge tone={l.environment === "PROD" ? "bad" : "warn"}>{l.environment}</Badge> },
    { key: "state",   header: "State",     render: (l) => <Badge tone={l.state === "RUNNING" ? "good" : l.state === "DEGRADED" || l.state === "FAILOVER_ACTIVE" ? "warn" : "bad"}>{l.state.replace("_"," ")}</Badge> },
    { key: "cred",    header: "Credential", render: (l) => (
      // `credentialSet` covers inline-encrypted secrets; `credentialRef`
      // fallback keeps the badge correct during rolling deploys.
      (l.credentialSet || l.credentialRef)
        ? <Badge tone="good">SET</Badge>
        : <Badge tone="bad">NOT SET</Badge>
    ) },
    { key: "live",    header: "Live",       render: (l) => (
      <Badge tone={l.enabled === false ? "warn" : "good"}>{l.enabled === false ? "DISABLED" : "ENABLED"}</Badge>
    ) },
    { key: "spread",  header: "Avg Spread", align: "right", render: (l) => <span className="mono-tab">{l.avgSpread}</span> },
    { key: "reject",  header: "Reject %",   align: "right", render: (l) => <span className="mono-tab">{l.rejectRate}%</span> },
    { key: "slip",    header: "Slippage",   align: "right", render: (l) => <span className="mono-tab">{l.slippageBps} bps</span> },
    { key: "pol",     header: "Policies",   align: "right", render: (l) => <span className="mono-tab">{l.routePolicies}</span> },
    { key: "bound",   header: "Tenants",    align: "right", render: (l) => <span className="mono-tab">{l.boundTenants}</span> },
    { key: "enabled", header: "On", align: "right", render: (l) => {
      const on = l.enabled !== false;
      return (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); toggleLPEnabled(l); }}
          title={on ? "Disable LP" : "Enable LP"}
          aria-pressed={on}
          className={`inline-flex h-4 w-8 items-center rounded-full border transition-colors ${on ? "border-good/50 bg-good/30" : "border-line bg-ink-700"}`}
        >
          <span className={`inline-block h-3 w-3 transform rounded-full bg-fg shadow transition-transform ${on ? "translate-x-4" : "translate-x-0.5"}`} />
        </button>
      );
    } },
    { key: "actions", header: "", align: "right", render: (l) => (
      <button onClick={(e) => { e.stopPropagation(); setEditLP(l); }}
        className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="LP Settings">
        <Settings2 className="h-3.5 w-3.5" />
      </button>
    ) },
  ];

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Trading Infrastructure","Liquidity Bridge & LP Management"]}
        title="Liquidity Bridge & LP Management"
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { openEntity({ kind: "lp", id: "policies" }); }}><Route className="mr-1 h-3 w-3" /> Route Policies</Button>
            <Button size="sm" variant="brand" onClick={() => {
              setAddOpen(true);
              setLpForm({ id: `LP-${String(lps.length + 1).padStart(2, "0")}`, name: "", region: "Global", bridge: "FIX_4_4" });
              setLpFormGov({ providerKey: "", credentialRef: "", runtimeConfigJson: "", capabilityFlagsJson: "" });
              setGovExpanded(false);
              setCreateError(null);
            }}><Waves className="mr-1 h-3 w-3" /> New LP</Button>
          </div>
        }
      />

      <Card>
        <CardHeader
          title="Provider Catalog"
          right={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHideDisabledLP((v) => !v)}
                className={`rounded border px-2 py-0.5 text-2xs uppercase tracking-wider transition-colors ${hideDisabledLP ? "border-brand-500/60 bg-brand-500/10 text-brand-300" : "border-line text-fgdim hover:text-fg"}`}
                title={hideDisabledLP ? "Show all LPs" : "Hide disabled LPs"}
              >
                Hide disabled ({disabledCount})
              </button>
              <Badge tone={SYNTHETIC_PANELS_HIDDEN ? "warn" : "info"}>
                {SYNTHETIC_PANELS_HIDDEN ? "Bridge metrics disabled" : "Bridge / Execution"}
              </Badge>
            </div>
          }
        />
        <CardBody>
          {SYNTHETIC_PANELS_HIDDEN && (
            <div className="mb-3 rounded border border-line bg-ink-800 p-2 text-xs text-fgdim">
              {syntheticPanelNotice("LP bridge health metrics (spread / reject / slippage)")}
              {" "}Admin CRUD remains enabled; metric columns show the last stored value which may not reflect a real LP session.
            </div>
          )}
          <DataGrid rows={visibleLPs} columns={columns} onRowClick={(l) => openEntity({ kind: "lp", id: l.id })} />
        </CardBody>
      </Card>

      {addOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/60 p-6 pt-16"
          onClick={() => !creating && setAddOpen(false)}
        >
          <div
            className="my-auto w-full max-w-[560px] rounded border border-line bg-ink-800 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-semibold">New Liquidity Provider</div>
            <div className="mt-1 text-2xs text-fgdim">
              Identity is required. Provider key, credential reference, and runtime config can be set now or later via the LP Settings panel.
            </div>

            {/* Section A — Identity */}
            <div className="mt-3 space-y-2">
              <div>
                <label className="text-2xs uppercase tracking-wider text-fgdim">ID</label>
                <input value={lpForm.id} onChange={e => setLpForm(p => ({ ...p, id: e.target.value }))} className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
              </div>
              <div>
                <label className="text-2xs uppercase tracking-wider text-fgdim">Provider Name</label>
                <input value={lpForm.name} onChange={e => setLpForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Citadel Connect" className="mt-1 w-full rounded border border-line bg-ink-900 p-2 text-xs focus:outline-none" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-2xs uppercase tracking-wider text-fgdim">Region</label>
                  <select value={lpForm.region} onChange={e => setLpForm(p => ({ ...p, region: e.target.value }))} className="mt-1 w-full rounded border border-line bg-ink-800 p-2 text-xs focus:outline-none">
                    {["Global","EU","APAC","MEA","LATAM","NA"].map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-2xs uppercase tracking-wider text-fgdim">Bridge</label>
                  <select value={lpForm.bridge} onChange={e => setLpForm(p => ({ ...p, bridge: e.target.value }))} className="mt-1 w-full rounded border border-line bg-ink-800 p-2 text-xs focus:outline-none">
                    {["FIX_4_4","FIX_5_0","PROPRIETARY","REST"].map(b => <option key={b} value={b}>{b.replace(/_/g, " ")}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Section B — Optional governance */}
            <div className="mt-4 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => setGovExpanded(v => !v)}
                className="flex w-full items-center justify-between text-2xs uppercase tracking-wider text-fgdim hover:text-fg"
              >
                <span>Provider & credentials (optional)</span>
                <span className="text-fg">{govExpanded ? "−" : "+"}</span>
              </button>

              {govExpanded && (
                <div className="mt-2 space-y-2">
                  <div>
                    <label className="text-2xs uppercase tracking-wider text-fgdim">Provider Key</label>
                    <input
                      list="lp-provider-key-options"
                      value={lpFormGov.providerKey}
                      onChange={e => setLpFormGov(p => ({ ...p, providerKey: e.target.value }))}
                      placeholder="fix-citadel"
                      className="mt-1 w-full rounded border border-line bg-ink-900 p-2 font-mono text-xs focus:outline-none"
                    />
                    <datalist id="lp-provider-key-options">
                      {LP_PROVIDER_KEY_OPTIONS.map(k => <option key={k} value={k} />)}
                    </datalist>
                  </div>
                  <div>
                    <label className="text-2xs uppercase tracking-wider text-fgdim">Credential Reference</label>
                    <input
                      value={lpFormGov.credentialRef}
                      onChange={e => setLpFormGov(p => ({ ...p, credentialRef: e.target.value }))}
                      placeholder="env:LP_CITADEL_API_KEY  |  secret://path/to/secret  |  file:///abs/path"
                      className="mt-1 w-full rounded border border-line bg-ink-900 p-2 font-mono text-xs focus:outline-none"
                    />
                    <div className="mt-1 text-2xs text-fgdim">
                      Pointer only — the raw secret never leaves the server. Stamps <span className="mono-tab">credentialUpdatedAt</span> on save.
                    </div>
                  </div>
                  <div>
                    <label className="text-2xs uppercase tracking-wider text-fgdim">Runtime Config (JSON object, optional)</label>
                    <textarea
                      rows={5}
                      value={lpFormGov.runtimeConfigJson}
                      onChange={e => setLpFormGov(p => ({ ...p, runtimeConfigJson: e.target.value }))}
                      placeholder={`{\n  "host": "fix.citadel.com",\n  "port": 9876\n}`}
                      spellCheck={false}
                      className="mt-1 w-full rounded border border-line bg-ink-900 p-2 font-mono text-xs focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-2xs uppercase tracking-wider text-fgdim">Capability Flags (JSON object, optional)</label>
                    <textarea
                      rows={4}
                      value={lpFormGov.capabilityFlagsJson}
                      onChange={e => setLpFormGov(p => ({ ...p, capabilityFlagsJson: e.target.value }))}
                      placeholder={`{\n  "supportsResting": true,\n  "supportsIOC": true\n}`}
                      spellCheck={false}
                      className="mt-1 w-full rounded border border-line bg-ink-900 p-2 font-mono text-xs focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {createError && (
              <div className="mt-3 rounded border border-bad/50 bg-bad/10 p-2 text-2xs text-bad">{createError}</div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setAddOpen(false)} disabled={creating}>Cancel</Button>
              <Button
                size="sm"
                variant="brand"
                disabled={!lpForm.name.trim() || !lpForm.id.trim() || creating}
                onClick={async () => {
                  setCreateError(null);

                  // Build POST payload — only include governance fields the user actually filled in.
                  const payload: Record<string, unknown> = { ...lpForm };

                  if (lpFormGov.providerKey.trim()) payload.providerKey = lpFormGov.providerKey.trim();
                  if (lpFormGov.credentialRef.trim()) payload.credentialRef = lpFormGov.credentialRef.trim();

                  if (lpFormGov.runtimeConfigJson.trim()) {
                    try {
                      const parsed = JSON.parse(lpFormGov.runtimeConfigJson) as unknown;
                      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                        setCreateError("Runtime Config must be a JSON object");
                        return;
                      }
                      payload.runtimeConfig = parsed;
                    } catch (err) {
                      setCreateError(`Runtime Config JSON invalid: ${err instanceof Error ? err.message : String(err)}`);
                      return;
                    }
                  }

                  if (lpFormGov.capabilityFlagsJson.trim()) {
                    try {
                      const parsed = JSON.parse(lpFormGov.capabilityFlagsJson) as unknown;
                      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                        setCreateError("Capability Flags must be a JSON object");
                        return;
                      }
                      payload.capabilityFlags = parsed;
                    } catch (err) {
                      setCreateError(`Capability Flags JSON invalid: ${err instanceof Error ? err.message : String(err)}`);
                      return;
                    }
                  }

                  setCreating(true);
                  try {
                    await apiPost("/api/lps", payload);
                    setFlash(`LP ${lpForm.name} created`);
                    setAddOpen(false);
                    refresh();
                  } catch (err: unknown) {
                    setCreateError(err instanceof Error ? err.message : "Failed to create LP");
                  } finally {
                    setCreating(false);
                  }
                }}
              >
                {creating ? "Creating…" : "Create LP"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!editLP} onClose={() => setEditLP(null)} title={`LP Settings — ${editLP?.name ?? ""}`} width={680}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!editLP) return;
          try {
            await apiPatch(`/api/lps/${editLP.id}`, { name: editForm.name, region: editForm.region, bridge: editForm.bridge });
            setFlash(`Settings saved for ${editLP.name}`); setEditLP(null); refresh();
          } catch (err) { setFlash(err instanceof ApiError ? err.message : "Failed to save LP settings"); }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">LP ID</div><Input value={editLP?.id ?? ""} disabled className="opacity-60" /></label>
          <label className="block text-xs text-fgdim"><div className="mb-1">Name</div><Input value={editForm.name} onChange={(e) => setEditForm(f => ({ ...f, name: e.target.value }))} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-fgdim"><div className="mb-1">Region</div>
              <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={editForm.region} onChange={(e) => setEditForm(f => ({ ...f, region: e.target.value }))}>
                {["Global", "EU", "APAC", "MEA", "LATAM", "NA"].map(r => <option key={r}>{r}</option>)}
              </select>
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Bridge Protocol</div>
              <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={editForm.bridge} onChange={(e) => setEditForm(f => ({ ...f, bridge: e.target.value }))}>
                {["FIX_4_4", "FIX_5_0", "PROPRIETARY", "REST"].map(b => <option key={b}>{b.replace(/_/g, " ")}</option>)}
              </select>
            </label>
          </div>
          <div className="border-t border-line pt-3 text-xs font-medium text-fgdim">Thresholds & Limits</div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs text-fgdim"><div className="mb-1">Max Spread</div>
              <input type="number" step="0.1" value={editForm.spreadThreshold} onChange={(e) => setEditForm(f => ({ ...f, spreadThreshold: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Max Reject %</div>
              <input type="number" step="0.5" value={editForm.rejectThreshold} onChange={(e) => setEditForm(f => ({ ...f, rejectThreshold: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Slippage Limit (bps)</div>
              <input type="number" step="1" value={editForm.slippageLimit} onChange={(e) => setEditForm(f => ({ ...f, slippageLimit: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditLP(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Settings</Button>
          </div>
        </form>

        {editLP && (
          <div className="mt-4 border-t border-line pt-4">
            <CredentialPanel
              resourceLabel={`${editLP.name} (${editLP.id})`}
              providerKey={editLP.providerKey ?? null}
              providerKeyOptions={LP_PROVIDER_KEY_OPTIONS}
              credentialRef={editLP.credentialRef ?? null}
              credentialUpdatedAt={editLP.credentialUpdatedAt ?? null}
              enabled={editLP.enabled}
              canEdit
              lastTest={{
                at: editLP.lastConnectionTestAt ?? null,
                status: editLP.lastConnectionTestStatus ?? null,
                detail: editLP.lastConnectionTestDetail ?? null,
              }}
              onSave={async ({ providerKey, credentialRef }) => {
                if (!editLP) return;
                await apiPatch(`/api/lps/${editLP.id}`, { providerKey, credentialRef });
                setFlash(`Credential reference saved for ${editLP.name}`);
                refresh();
              }}
              onTest={async () => {
                if (!editLP) throw new Error("No LP selected");
                const result = await apiPost<LpConnectionTestResult>(`/api/lps/${editLP.id}/connection-test`, {});
                refresh();
                return {
                  ok: result.ok,
                  status: result.status,
                  detail: result.detail,
                  testedAt: result.testedAt,
                };
              }}
            />
          </div>
        )}

        {editLP && (
          <div className="mt-4 border-t border-line pt-4">
            <LpRuntimeConfigEditor
              bridge={editLP.bridge as "FIX_4_4" | "FIX_5_0" | "PROPRIETARY" | "REST"}
              value={editLP.runtimeConfig ?? null}
              canEdit
              onSave={async (next) => {
                if (!editLP) return;
                await apiPatch(`/api/lps/${editLP.id}`, { runtimeConfig: next });
                setFlash(`Runtime configuration saved for ${editLP.name}`);
                refresh();
              }}
            />
          </div>
        )}

        {editLP && (
          <div className="mt-4 border-t border-line pt-4">
            <CapabilityFlagsEditor
              label="LP capability flags"
              value={editLP.capabilityFlags ?? null}
              canEdit
              hint={<>Common LP flags: <span className="mono-tab">supportsResting</span>, <span className="mono-tab">supportsIOC</span>, <span className="mono-tab">supportsAggregation</span>, <span className="mono-tab">disableDuringRollover</span>.</>}
              onSave={async (next) => {
                if (!editLP) return;
                await apiPatch(`/api/lps/${editLP.id}`, { capabilityFlags: next });
                setFlash(`Capability flags saved for ${editLP.name}`);
                refresh();
              }}
            />
          </div>
        )}

        {editLP && (
          <div className="mt-4 border-t border-line pt-4">
            <div className="text-xs font-medium text-fgdim">Lifecycle</div>
            <div className="mt-2 flex items-center justify-between rounded border border-line bg-ink-900/40 p-3">
              <div>
                <div className="text-xs font-semibold">{editLP.enabled === false ? "Disabled" : "Enabled"}</div>
                <div className="mt-0.5 text-2xs text-fgdim">
                  Soft-disable hides the LP from routing and quoting without dropping its configuration.
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => editLP && toggleLPEnabled(editLP)}
              >
                {editLP.enabled === false ? "Enable LP" : "Disable LP"}
              </Button>
            </div>

            <div className="mt-2 rounded border border-bad/40 bg-bad/5 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-bad">Delete LP</div>
                  <div className="mt-0.5 text-2xs text-fgdim">
                    Permanent. Only allowed when no tenant bindings exist on this LP.
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={deletingLP === editLP.id}
                  onClick={() => editLP && deleteLP(editLP)}
                  className="border-bad/60 text-bad hover:bg-bad/10"
                >
                  {deletingLP === editLP.id ? "Deleting…" : "Delete"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Route Policy Templates" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {[
                { n: "A-Book Pass-through", d: "Retail · spot FX · low-size" },
                { n: "B-Book Internal", d: "Retail · spread-capture · dealing desk reviewed" },
                { n: "Hybrid by Symbol", d: "A for majors · B for exotics · per-symbol" },
                { n: "Aggregated Best-of-4", d: "4-way LP aggregation with VWAP selection" },
                { n: "Failover to Cold", d: "Switch to TrueEight on primary bridge loss" },
              ].map((t) => (
                <li key={t.n} className="flex items-center justify-between px-3 py-2">
                  <div><div className="font-medium">{t.n}</div><div className="text-2xs text-fgdim">{t.d}</div></div>
                  <Badge tone="info">Template</Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Health Observability (24h)" />
          <CardBody className="space-y-2 text-xs">
            <Row k="Avg latency (all LPs)"  v="42 ms" />
            <Row k="Peak slippage event"    v="LP-05 · 9.8 bps at 04:22" />
            <Row k="Requote spike"          v="LP-03 · 1.4 → 2.2%" />
            <Row k="Failover activations"   v="1 (LP-05 → LP-01)" />
            <Row k="Credential expiry"      v="LP-04 Vault secret · 12d" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex items-center justify-between"><span className="text-fgdim">{k}</span><span className="mono-tab">{v}</span></div>;
}
