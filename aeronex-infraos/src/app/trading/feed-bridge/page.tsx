"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { useShell } from "@/components/shell/shell-context";
import type { FeedProvider, LiquidityProvider } from "@/types";
import { Radio, Zap, Settings2, Plug, Cable, Waves, Plus } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { apiPatch, apiPost, apiDelete, ApiError } from "@/lib/api-client";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { toFeedProvider, toLP } from "@/lib/adapters";
import type { FeedProvider as ApiFP, LiquidityProvider as ApiLP, FeedConnectionTestResult } from "@/lib/api-types";
import { CredentialPanel } from "@/components/credentials/credential-panel";
import { FeedProviderRuntimeConfigEditor } from "@/components/feed-provider/runtime-config-editor";
import { CapabilityFlagsEditor } from "@/components/governance/capability-flags-editor";
import Link from "next/link";

// Curated set of provider keys offered in the dropdown. Free-text fallback is
// supported by the panel — but for ops sanity we list the registered adapters.
const FEED_PROVIDER_KEY_OPTIONS = ["twelve-data", "mt5-connector", "fastforex", "internal-simulated"];

const FP_MODE_OPTIONS = ["PRIMARY", "STANDBY", "BACKUP", "AGGREGATED"] as const;

type CreateProviderForm = {
  id: string;
  name: string;
  providerKey: string;
  mode: (typeof FP_MODE_OPTIONS)[number];
  enabled: boolean;
  credentialSecret: string;
  credentialRef: string;
  runtimeConfigRaw: string;
};

const EMPTY_CREATE_FORM: CreateProviderForm = {
  id: "",
  name: "",
  providerKey: "fastforex",
  mode: "PRIMARY",
  enabled: true,
  credentialSecret: "",
  credentialRef: "",
  runtimeConfigRaw: "",
};

export default function Page() {
  const { openEntity } = useShell();
  const { data, refresh } = useApi<ApiFP[]>("/api/feed-providers");
  const feedProviders: FeedProvider[] = data ? data.map(toFeedProvider) : [];
  const { data: lpData, refresh: refreshLPs } = useApi<ApiLP[]>("/api/lps");
  const lps: LiquidityProvider[] = lpData ? lpData.map(toLP) : [];
  const [flash, setFlash] = React.useState<string | null>(null);
  const [failing, setFailing] = React.useState(false);
  // Show disabled by default — operators need to be able to find an LP/FP they
  // just toggled off in order to flip it back on. The "Hide disabled" chip lets
  // them declutter once the catalog is large.
  const [hideDisabled, setHideDisabled] = React.useState(false);
  const [hideDisabledLP, setHideDisabledLP] = React.useState(false);
  const [editFP, setEditFP] = React.useState<FeedProvider | null>(null);
  const [deletingFP, setDeletingFP] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [createForm, setCreateForm] = React.useState<CreateProviderForm>(EMPTY_CREATE_FORM);
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  // Inline API-key paste field on the edit modal — used to rotate the secret
  // without having to construct a credentialRef pointer.
  const [editCredentialSecret, setEditCredentialSecret] = React.useState("");
  const [savingEditSecret, setSavingEditSecret] = React.useState(false);
  // Optimistic enabled-state map: keeps the UI in sync immediately on toggle
  // click so the user does not perceive staleness while the PATCH + refresh
  // round-trip completes. Cleared per-id once the refresh returns.
  const [optimisticFP, setOptimisticFP] = React.useState<Record<string, boolean>>({});
  const [optimisticLP, setOptimisticLP] = React.useState<Record<string, boolean>>({});

  const fpWithOptimistic = feedProviders.map(f =>
    f.id in optimisticFP ? { ...f, enabled: optimisticFP[f.id] } : f,
  );
  const lpsWithOptimistic = lps.map(l =>
    l.id in optimisticLP ? { ...l, enabled: optimisticLP[l.id] } : l,
  );
  // "Non-usable" = explicitly disabled. By default the operator only sees usable providers.
  const visibleFPs = hideDisabled ? fpWithOptimistic.filter(f => f.enabled !== false) : fpWithOptimistic;
  const visibleLPs = hideDisabledLP ? lpsWithOptimistic.filter(l => l.enabled !== false) : lpsWithOptimistic;

  async function toggleEnabled(f: FeedProvider) {
    const next = f.enabled === false;
    setOptimisticFP(prev => ({ ...prev, [f.id]: next }));
    try {
      await apiPatch(`/api/feed-providers/${f.id}`, { enabled: next });
      setFlash(`${f.name} ${next ? "enabled" : "disabled"}`);
      refresh();
      setOptimisticFP(prev => { const n = { ...prev }; delete n[f.id]; return n; });
    } catch (err) {
      setOptimisticFP(prev => { const n = { ...prev }; delete n[f.id]; return n; });
      setFlash(err instanceof ApiError ? err.message : `Failed to ${next ? "enable" : "disable"} ${f.name}`);
    }
  }

  async function toggleLPEnabled(l: LiquidityProvider) {
    const next = l.enabled === false;
    setOptimisticLP(prev => ({ ...prev, [l.id]: next }));
    try {
      await apiPatch(`/api/lps/${l.id}`, { enabled: next });
      setFlash(`${l.name} ${next ? "enabled" : "disabled"}`);
      refreshLPs();
      setOptimisticLP(prev => { const n = { ...prev }; delete n[l.id]; return n; });
    } catch (err) {
      setOptimisticLP(prev => { const n = { ...prev }; delete n[l.id]; return n; });
      setFlash(err instanceof ApiError ? err.message : `Failed to ${next ? "enable" : "disable"} ${l.name}`);
    }
  }

  async function deleteFP(f: FeedProvider) {
    const ok = typeof window !== "undefined"
      ? window.confirm(`Delete feed provider "${f.name}" (${f.id})?\n\nThis cannot be undone. The provider must have zero tenant bindings; soft-disable with the toggle if you only want to take it offline.`)
      : true;
    if (!ok) return;
    setDeletingFP(f.id);
    try {
      await apiDelete(`/api/feed-providers/${f.id}`);
      setFlash(`Deleted ${f.name}`);
      setEditFP(null);
      refresh();
    } catch (err) {
      setFlash(err instanceof ApiError ? err.message : `Failed to delete ${f.name}`);
    } finally {
      setDeletingFP(null);
    }
  }
  function openCreateModal() {
    setCreateForm(EMPTY_CREATE_FORM);
    setCreateError(null);
    setCreateOpen(true);
  }

  async function submitCreateProvider(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    const id = createForm.id.trim();
    const name = createForm.name.trim();
    if (!id) { setCreateError("Provider ID is required"); return; }
    if (!name) { setCreateError("Provider name is required"); return; }

    // Parse optional runtime config JSON.
    let runtimeConfig: Record<string, unknown> | null = null;
    const rcRaw = createForm.runtimeConfigRaw.trim();
    if (rcRaw) {
      try {
        const parsed = JSON.parse(rcRaw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          runtimeConfig = parsed as Record<string, unknown>;
        } else {
          setCreateError("Runtime Config must be a JSON object");
          return;
        }
      } catch {
        setCreateError("Runtime Config is not valid JSON");
        return;
      }
    }

    const payload: Record<string, unknown> = {
      id,
      name,
      providerKey: createForm.providerKey || null,
      mode: createForm.mode,
      enabled: createForm.enabled,
    };
    if (createForm.credentialSecret.trim()) payload.credentialSecret = createForm.credentialSecret.trim();
    if (createForm.credentialRef.trim()) payload.credentialRef = createForm.credentialRef.trim();
    if (runtimeConfig) payload.runtimeConfig = runtimeConfig;

    setCreating(true);
    try {
      await apiPost("/api/feed-providers", payload);
      setFlash(`Provider ${name} created`);
      setCreateOpen(false);
      refresh();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "Failed to create provider");
    } finally {
      setCreating(false);
    }
  }

  async function rotateEditCredentialSecret() {
    if (!editFP) return;
    const raw = editCredentialSecret.trim();
    if (!raw) {
      setFlash("Paste an API key first");
      return;
    }
    setSavingEditSecret(true);
    try {
      await apiPatch(`/api/feed-providers/${editFP.id}`, { credentialSecret: raw });
      setFlash(`API key rotated for ${editFP.name}`);
      setEditCredentialSecret("");
      refresh();
    } catch (err) {
      setFlash(err instanceof ApiError ? err.message : "Failed to rotate API key");
    } finally {
      setSavingEditSecret(false);
    }
  }

  const [fpForm, setFPForm] = React.useState({ tickDelayThreshold: "25", errorRateThreshold: "2", heartbeatMissed: "3", cooldownSec: "180", mode: "PRIMARY" });
  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3000); return () => clearTimeout(t); } }, [flash]);
  React.useEffect(() => {
    if (editFP) {
      setFPForm({
        tickDelayThreshold: "25",
        errorRateThreshold: "2",
        heartbeatMissed: "3",
        cooldownSec: "180",
        mode: editFP.type ?? "PRIMARY",
      });
      setEditCredentialSecret("");
    }
  }, [editFP]);

  const columns: Column<FeedProvider>[] = [
    { key: "name",   header: "Provider", render: (f) => (
        <Link href={`/trading/feed-bridge/${f.id}`} onClick={(e) => e.stopPropagation()} className="block hover:underline">
          <div className="font-medium text-brand-400">{f.name}</div>
          <div className="text-2xs text-fgdim">{f.id}</div>
        </Link>
      )},
    { key: "type",      header: "Mode",    render: (f) => <Badge tone="info">{f.type}</Badge> },
    { key: "state",     header: "State",   render: (f) => <Badge tone={f.state === "RUNNING" ? "good" : f.state === "DEGRADED" || f.state === "FAILOVER_ACTIVE" ? "warn" : "bad"}>{f.state.replace("_"," ")}</Badge> },
    { key: "adapter",   header: "Adapter", render: (f) => (
      f.providerKey
        ? <span className="mono-tab text-2xs text-fg">{f.providerKey}</span>
        : <span className="text-2xs text-fgdim">—</span>
    ) },
    { key: "latency",   header: "Latency", align: "right", render: (f) => <span className="mono-tab">{f.latencyMs} ms</span> },
    { key: "tick",      header: "Tick Δ",  align: "right", render: (f) => <span className="mono-tab">{f.tickDelayMs} ms</span> },
    { key: "uptime",    header: "Uptime 30d", align: "right", render: (f) => <span className="mono-tab">{f.uptimePct}%</span> },
    { key: "symbols",   header: "Symbols", align: "right", render: (f) => <span className="mono-tab">{f.symbols}</span> },
    { key: "tenants",   header: "Tenants", align: "right", render: (f) => <span className="mono-tab">{f.connectedTenants}</span> },
    { key: "quality",   header: "Quality", align: "right", render: (f) => <Badge tone={f.qualityScore >= 90 ? "good" : f.qualityScore >= 75 ? "warn" : "bad"}>{f.qualityScore}</Badge> },
    {
      key: "credential",
      header: "Credential",
      align: "right",
      render: (f) =>
        // `credentialSet` is authoritative — it's true for inline-encrypted
        // secrets AND for credentialRef pointers. Fall back to `credentialRef`
        // for rolling-deploy skew.
        (f.credentialSet || f.credentialRef)
          ? (
            <div className="flex flex-col items-end gap-0.5">
              <Badge tone="good">SET</Badge>
              {f.credentialUpdatedAt && (
                <span className="text-[10px] text-fgdim" title={f.credentialUpdatedAt}>
                  updated {new Date(f.credentialUpdatedAt).toLocaleString()}
                </span>
              )}
            </div>
          )
          : <Badge tone="bad">NOT SET</Badge>,
    },
    {
      key: "live",
      header: "Live",
      align: "right",
      render: (f) => <Badge tone={f.enabled === false ? "warn" : "good"}>{f.enabled === false ? "DISABLED" : "ENABLED"}</Badge>,
    },
    {
      key: "enabled",
      header: "Toggle",
      align: "right",
      render: (f) => {
        const on = f.enabled !== false;
        return (
          <button
            onClick={(e) => { e.stopPropagation(); void toggleEnabled(f); }}
            title={on ? "Disable provider" : "Enable provider"}
            className={`inline-flex h-5 w-9 items-center rounded-full transition-colors ${on ? "bg-brand-500/80" : "bg-line"}`}
            aria-pressed={on}
          >
            <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : "translate-x-0.5"}`} />
          </button>
        );
      },
    },
    { key: "actions", header: "", align: "right", render: (f) => (
      <button onClick={(e) => { e.stopPropagation(); setEditFP(f); }}
        className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="Provider Settings">
        <Settings2 className="h-3.5 w-3.5" />
      </button>
    ) },
  ];

  const lpColumns: Column<LiquidityProvider>[] = [
    { key: "name", header: "Liquidity Provider", render: (l) => (
      <Link href={`/trading/lp/${l.id}`} onClick={(e) => e.stopPropagation()} className="block hover:underline">
        <div className="font-medium text-brand-400">{l.name}</div>
        <div className="text-2xs text-fgdim">{l.id}</div>
      </Link>
    ) },
    { key: "bridge", header: "Bridge",      render: (l) => <Badge tone="info">{l.bridge}</Badge> },
    { key: "env",    header: "Env",         render: (l) => <Badge tone={l.environment === "PROD" ? "good" : "warn"}>{l.environment}</Badge> },
    { key: "state",  header: "State",       render: (l) => <Badge tone={l.state === "RUNNING" ? "good" : l.state === "DEGRADED" || l.state === "FAILOVER_ACTIVE" ? "warn" : "bad"}>{l.state.replace("_"," ")}</Badge> },
    { key: "adapter", header: "Adapter",    render: (l) => (
      l.providerKey
        ? <span className="mono-tab text-2xs text-fg">{l.providerKey}</span>
        : <span className="text-2xs text-fgdim">—</span>
    ) },
    { key: "spread", header: "Avg Spread",  align: "right", render: (l) => <span className="mono-tab">{l.avgSpread}</span> },
    { key: "reject", header: "Reject %",    align: "right", render: (l) => <span className="mono-tab">{l.rejectRate}%</span> },
    { key: "slip",   header: "Slip (bps)",  align: "right", render: (l) => <span className="mono-tab">{l.slippageBps}</span> },
    {
      key: "credential",
      header: "Credential",
      align: "right",
      render: (l) =>
        // See FP credential column above for rationale.
        (l.credentialSet || l.credentialRef)
          ? (
            <div className="flex flex-col items-end gap-0.5">
              <Badge tone="good">SET</Badge>
              {l.credentialUpdatedAt && (
                <span className="text-[10px] text-fgdim" title={l.credentialUpdatedAt}>
                  updated {new Date(l.credentialUpdatedAt).toLocaleString()}
                </span>
              )}
            </div>
          )
          : <Badge tone="bad">NOT SET</Badge>,
    },
    {
      key: "live",
      header: "Live",
      align: "right",
      render: (l) => <Badge tone={l.enabled === false ? "warn" : "good"}>{l.enabled === false ? "DISABLED" : "ENABLED"}</Badge>,
    },
    {
      key: "enabled",
      header: "Toggle",
      align: "right",
      render: (l) => {
        const on = l.enabled !== false;
        return (
          <button
            onClick={(e) => { e.stopPropagation(); void toggleLPEnabled(l); }}
            title={on ? "Disable LP" : "Enable LP"}
            className={`inline-flex h-5 w-9 items-center rounded-full transition-colors ${on ? "bg-brand-500/80" : "bg-line"}`}
            aria-pressed={on}
          >
            <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : "translate-x-0.5"}`} />
          </button>
        );
      },
    },
    { key: "actions", header: "", align: "right", render: (l) => (
      <Link href={`/trading/lp/${l.id}`} onClick={(e) => e.stopPropagation()}
        className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="Open LP Settings">
        <Settings2 className="h-3.5 w-3.5" />
      </Link>
    ) },
  ];

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Trading Infrastructure","Feed & Bridge Layer"]}
        title="Feed & Bridge Layer"
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={openCreateModal}><Plus className="mr-1 h-3 w-3" /> New Provider</Button>
            <Button size="sm" variant="outline" onClick={() => { openEntity({ kind: "feed", id: "health-timeline" }); }}><Radio className="mr-1 h-3 w-3" /> Health Timeline</Button>
            <Button size="sm" variant="brand" disabled={failing} onClick={async () => {
              setFailing(true); setFlash("Feed failover triggered…");
              try {
                const primary = feedProviders.find(f => f.type === "PRIMARY") ?? feedProviders[0];
                const res = await apiPatch<{ message: string }>(`/api/feed-providers/${primary?.id ?? "FP-001"}`, { action: "failover" });
                setFlash(res.message ?? "Failover complete"); refresh();
              } catch { setFlash("Failover failed"); }
              finally { setFailing(false); }
            }}><Zap className="mr-1 h-3 w-3" /> {failing ? "Failing over…" : "Trigger Failover"}</Button>
          </div>
        }
      />

      <div className="grid gap-3 lg:grid-cols-4">
        <Tile label="Active Providers" value={feedProviders.length} />
        <Tile label="Running"          value={feedProviders.filter(f => f.state === "RUNNING").length} tone="good" />
        <Tile label="Degraded"         value={feedProviders.filter(f => f.state === "DEGRADED").length} tone="warn" />
        <Tile label="Failover Active"  value={feedProviders.filter(f => f.state === "FAILOVER_ACTIVE").length} tone="warn" />
      </div>

      <Mt5ConnectorStatusCard />

      <Card>
        <CardHeader
          title="Providers"
          right={
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-2xs text-fgdim hover:text-fg">
                <input
                  type="checkbox"
                  checked={hideDisabled}
                  onChange={(e) => setHideDisabled(e.target.checked)}
                  className="h-3 w-3 accent-brand-500"
                />
                Hide disabled ({fpWithOptimistic.filter(f => f.enabled === false).length})
              </label>
              <Button size="sm" variant="brand" onClick={openCreateModal}><Plus className="mr-1 h-3 w-3" /> New Provider</Button>
              <Badge tone="info">Normalized feed catalog</Badge>
            </div>
          }
        />
        <CardBody>
          <DataGrid rows={visibleFPs} columns={columns} onRowClick={(f) => openEntity({ kind: "feed", id: f.id })} />
          {visibleFPs.length === 0 && feedProviders.length > 0 && hideDisabled && (
            <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-3 text-2xs text-fgdim">
              <span>{fpWithOptimistic.filter(f => f.enabled === false).length} provider(s) are hidden by the disabled filter.</span>
              <button
                onClick={() => setHideDisabled(false)}
                className="rounded border border-brand-500/40 bg-brand-500/10 px-2 py-1 text-xs font-medium text-brand-300 hover:bg-brand-500/20"
              >
                Show disabled
              </button>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={<span className="flex items-center gap-2"><Waves className="h-4 w-4 text-brand-400" /> LP Bridges</span>}
          subtitle="Liquidity provider bridges paired with the feed catalog above. Full LP editing lives on the dedicated LP page."
          right={
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-2xs text-fgdim hover:text-fg">
                <input
                  type="checkbox"
                  checked={hideDisabledLP}
                  onChange={(e) => setHideDisabledLP(e.target.checked)}
                  className="h-3 w-3 accent-brand-500"
                />
                Hide disabled ({lpsWithOptimistic.filter(l => l.enabled === false).length})
              </label>
              <Link href="/trading/lp" className="rounded border border-line bg-ink-700 px-2 py-1 text-2xs text-fgdim hover:text-fg" onClick={(e) => e.stopPropagation()}>
                Manage LPs →
              </Link>
            </div>
          }
        />
        <CardBody>
          <DataGrid rows={visibleLPs} columns={lpColumns} onRowClick={(l) => openEntity({ kind: "lp", id: l.id })} />
          {visibleLPs.length === 0 && lps.length > 0 && hideDisabledLP && (
            <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-3 text-2xs text-fgdim">
              <span>{lpsWithOptimistic.filter(l => l.enabled === false).length} LP(s) are hidden by the disabled filter.</span>
              <button
                onClick={() => setHideDisabledLP(false)}
                className="rounded border border-brand-500/40 bg-brand-500/10 px-2 py-1 text-xs font-medium text-brand-300 hover:bg-brand-500/20"
              >
                Show disabled
              </button>
            </div>
          )}
          {lps.length === 0 && (
            <div className="border-t border-line px-3 py-6 text-center text-2xs text-fgdim">
              No liquidity providers configured yet. Use <Link href="/trading/lp" className="text-brand-400 hover:underline">Manage LPs →</Link> to add one.
            </div>
          )}
        </CardBody>
      </Card>

      <Modal open={createOpen} onClose={() => { if (!creating) setCreateOpen(false); }} title="New Feed Provider" width={640}>
        <form onSubmit={submitCreateProvider} className="space-y-3">
          <div className="rounded border border-line bg-ink-900/40 p-3 text-2xs text-fgdim">
            Creates a new <span className="mono-tab text-fg">FeedProvider</span> row. In strict production, only allowlisted provider keys (<span className="mono-tab">twelve-data</span>, eligibility-gated <span className="mono-tab">mt5-connector</span> / <span className="mono-tab">fastforex</span>) may be enabled. Disabled rows are accepted for staging — flip the gate before enabling.
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Provider ID <span className="text-bad">*</span></div>
              <Input
                value={createForm.id}
                onChange={(e) => setCreateForm(f => ({ ...f, id: e.target.value }))}
                placeholder="FP-FASTFOREX"
                autoFocus
              />
              <div className="mt-1 text-[10px] text-fgdim">Stable identifier. Used in URLs and audit logs.</div>
            </label>
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Display Name <span className="text-bad">*</span></div>
              <Input
                value={createForm.name}
                onChange={(e) => setCreateForm(f => ({ ...f, name: e.target.value }))}
                placeholder="FastForex"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Provider Key (adapter)</div>
              <select
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
                value={createForm.providerKey}
                onChange={(e) => setCreateForm(f => ({ ...f, providerKey: e.target.value }))}
              >
                {FEED_PROVIDER_KEY_OPTIONS.map(k => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <label className="block text-xs text-fgdim">
              <div className="mb-1">Mode</div>
              <select
                className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg"
                value={createForm.mode}
                onChange={(e) => setCreateForm(f => ({ ...f, mode: e.target.value as CreateProviderForm["mode"] }))}
              >
                {FP_MODE_OPTIONS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
            <input
              type="checkbox"
              checked={createForm.enabled}
              onChange={(e) => setCreateForm(f => ({ ...f, enabled: e.target.checked }))}
              className="h-3 w-3 accent-brand-500"
            />
            Enabled at create time
          </label>
          <div className="border-t border-line pt-3 text-xs font-medium text-fgdim">Credentials</div>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">API Key (paste raw secret)</div>
            <Input
              type="password"
              autoComplete="off"
              value={createForm.credentialSecret}
              onChange={(e) => setCreateForm(f => ({ ...f, credentialSecret: e.target.value }))}
              placeholder="your-fastforex-api-key"
            />
            <div className="mt-1 text-[10px] text-fgdim">AES-256-GCM encrypted before persistence. Plaintext never logged.</div>
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Credential Reference (optional pointer)</div>
            <Input
              value={createForm.credentialRef}
              onChange={(e) => setCreateForm(f => ({ ...f, credentialRef: e.target.value }))}
              placeholder="env://FASTFOREX_API_KEY or file:///var/secrets/fastforex"
            />
            <div className="mt-1 text-[10px] text-fgdim">Use this for Docker secrets / K8s projected volumes instead of inline.</div>
          </label>
          <label className="block text-xs text-fgdim">
            <div className="mb-1">Runtime Config (JSON, optional)</div>
            <textarea
              value={createForm.runtimeConfigRaw}
              onChange={(e) => setCreateForm(f => ({ ...f, runtimeConfigRaw: e.target.value }))}
              rows={5}
              className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 font-mono text-xs text-fg focus:outline-none"
              placeholder={'{\n  "defaultSymbols": ["EURUSD","GBPUSD","XAUUSD"],\n  "derivedSpreadBps": 2\n}'}
            />
          </label>
          {createError && (
            <div className="rounded border border-bad/40 bg-bad/10 px-2 py-1.5 text-2xs text-bad">{createError}</div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand" disabled={creating}>{creating ? "Creating…" : "Create Provider"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editFP} onClose={() => setEditFP(null)} title={`Provider Settings — ${editFP?.name ?? ""}`} width={640}>
        <div className="space-y-4">
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!editFP) return;
            try {
              await apiPatch(`/api/feed-providers/${editFP.id}`, { mode: fpForm.mode });
              setFlash(`Settings saved for ${editFP.name}`); refresh();
            } catch (err) { setFlash(err instanceof ApiError ? err.message : "Failed to save provider settings"); }
          }} className="space-y-3">
            <label className="block text-xs text-fgdim"><div className="mb-1">Provider ID</div><Input value={editFP?.id ?? ""} disabled className="opacity-60" /></label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Provider Name</div><Input value={editFP?.name ?? ""} disabled className="opacity-60" /></label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Mode</div>
              <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={fpForm.mode} onChange={(e) => setFPForm(f => ({ ...f, mode: e.target.value }))}>
                {["PRIMARY", "HOT_STANDBY", "COLD_STANDBY", "AGGREGATED"].map(m => <option key={m}>{m}</option>)}
              </select>
            </label>
            {editFP && (
              <div className="flex items-center justify-between rounded border border-line bg-ink-900/60 px-3 py-2">
                <div>
                  <div className="text-xs font-medium text-fg">Provider availability</div>
                  <div className="text-2xs text-fgdim">Disabled providers are hidden from the catalog and skipped during failover.</div>
                </div>
                <button
                  type="button"
                  onClick={() => editFP && toggleEnabled(editFP)}
                  className={`inline-flex h-5 w-9 items-center rounded-full transition-colors ${editFP.enabled !== false ? "bg-brand-500/80" : "bg-line"}`}
                  aria-pressed={editFP.enabled !== false}
                  title={editFP.enabled !== false ? "Disable provider" : "Enable provider"}
                >
                  <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${editFP.enabled !== false ? "translate-x-4" : "translate-x-0.5"}`} />
                </button>
              </div>
            )}
            <div className="border-t border-line pt-3 text-xs font-medium text-fgdim">Failover Thresholds</div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-fgdim"><div className="mb-1">Tick Delay Trigger (ms)</div>
                <input type="number" value={fpForm.tickDelayThreshold} onChange={(e) => setFPForm(f => ({ ...f, tickDelayThreshold: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
              </label>
              <label className="block text-xs text-fgdim"><div className="mb-1">Error Rate Trigger (%)</div>
                <input type="number" step="0.5" value={fpForm.errorRateThreshold} onChange={(e) => setFPForm(f => ({ ...f, errorRateThreshold: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
              </label>
              <label className="block text-xs text-fgdim"><div className="mb-1">Heartbeat Missed (intervals)</div>
                <input type="number" value={fpForm.heartbeatMissed} onChange={(e) => setFPForm(f => ({ ...f, heartbeatMissed: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
              </label>
              <label className="block text-xs text-fgdim"><div className="mb-1">Cooldown (seconds)</div>
                <input type="number" value={fpForm.cooldownSec} onChange={(e) => setFPForm(f => ({ ...f, cooldownSec: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" size="sm" variant="outline" onClick={() => setEditFP(null)}>Close</Button>
              <Button type="submit" size="sm" variant="brand">Save Settings</Button>
            </div>
          </form>

          {/* Destructive zone — kept visually separate so it cannot be hit by reflex. */}
          {editFP && (
            <div className="mt-2 rounded border border-bad/40 bg-bad/5 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-bad">Delete provider</div>
                  <div className="mt-0.5 text-2xs text-fgdim">
                    Permanent. Only allowed when no tenant bindings exist. To take a provider offline temporarily, use the toggle above instead.
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={deletingFP === editFP.id}
                  onClick={() => editFP && deleteFP(editFP)}
                  className="border-bad/60 text-bad hover:bg-bad/10"
                >
                  {deletingFP === editFP.id ? "Deleting…" : "Delete"}
                </Button>
              </div>
            </div>
          )}

          {editFP && (
            <div className="border-t border-line pt-4">
              <CredentialPanel
                resourceLabel={editFP.name}
                providerKey={editFP.providerKey ?? null}
                providerKeyOptions={FEED_PROVIDER_KEY_OPTIONS}
                credentialRef={editFP.credentialRef ?? null}
                credentialUpdatedAt={editFP.credentialUpdatedAt ?? null}
                enabled={editFP.enabled}
                lastTest={{
                  at: editFP.lastConnectionTestAt ?? null,
                  status: editFP.lastConnectionTestStatus ?? null,
                  detail: editFP.lastConnectionTestDetail ?? null,
                }}
                canEdit
                onSave={async ({ providerKey, credentialRef }) => {
                  await apiPatch(`/api/feed-providers/${editFP.id}`, {
                    providerKey: providerKey ?? undefined,
                    credentialRef: credentialRef ?? null,
                  });
                  setFlash(`Credential reference updated for ${editFP.name}`);
                  refresh();
                }}
                onTest={async () => {
                  const r = await apiPost<FeedConnectionTestResult>(`/api/feed-providers/${editFP.id}/connection-test`, {});
                  setFlash(r.ok ? `Connection OK: ${editFP.name}` : `Connection ${r.status}: ${r.detail}`);
                  refresh();
                  return r;
                }}
              />
              <div className="mt-3 rounded border border-line bg-ink-900/40 p-3">
                <div className="text-xs font-medium text-fg">Rotate inline API key</div>
                <div className="mt-0.5 text-2xs text-fgdim">
                  Paste a fresh secret to replace the stored credential. AES-256-GCM encrypted on save — plaintext is never logged or echoed back. Leave the field blank to keep the existing key.
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Input
                    type="password"
                    autoComplete="off"
                    value={editCredentialSecret}
                    onChange={(e) => setEditCredentialSecret(e.target.value)}
                    placeholder="paste new API key"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="brand"
                    onClick={rotateEditCredentialSecret}
                    disabled={savingEditSecret || !editCredentialSecret.trim()}
                  >
                    {savingEditSecret ? "Saving…" : "Rotate Key"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {editFP && (
            <div className="border-t border-line pt-4">
              <FeedProviderRuntimeConfigEditor
                providerKey={editFP.providerKey ?? null}
                value={editFP.runtimeConfig ?? null}
                canEdit
                onSave={async (next) => {
                  if (!editFP) return;
                  await apiPatch(`/api/feed-providers/${editFP.id}`, { runtimeConfig: next });
                  setFlash(`Runtime configuration saved for ${editFP.name}`);
                  refresh();
                }}
              />
            </div>
          )}

          {editFP && (
            <div className="border-t border-line pt-4">
              <CapabilityFlagsEditor
                label="Feed provider capability flags"
                value={editFP.capabilityFlags ?? null}
                canEdit
                hint={<>Common FP flags: <span className="mono-tab">supportsLevel2</span>, <span className="mono-tab">supportsTrades</span>, <span className="mono-tab">supportsHistoricBars</span>, <span className="mono-tab">requiresApiKey</span>.</>}
                onSave={async (next) => {
                  if (!editFP) return;
                  await apiPatch(`/api/feed-providers/${editFP.id}`, { capabilityFlags: next });
                  setFlash(`Capability flags saved for ${editFP.name}`);
                  refresh();
                }}
              />
            </div>
          )}
        </div>
      </Modal>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Failover Policies" />
          <CardBody className="space-y-1.5 text-xs">
            <Row k="Trigger: tick_delay"    v="> 25 ms" />
            <Row k="Trigger: error_rate"    v="> 2%" />
            <Row k="Trigger: heartbeat"     v="missing 3 intervals" />
            <Row k="Default mode"           v="Primary + Hot Standby" />
            <Row k="Cooldown"               v="180 s" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Failover Events (24h)" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              <li className="flex items-center justify-between px-3 py-2">
                <div>
                  <div className="font-medium">FP-001 → FP-002</div>
                  <div className="text-2xs text-fgdim">Primary delay exceeded 30ms · BRK-1003 · 06:45</div>
                </div>
                <Badge tone="warn">AUTO</Badge>
              </li>
              <li className="flex items-center justify-between px-3 py-2">
                <div>
                  <div className="font-medium">FP-005 tenant override</div>
                  <div className="text-2xs text-fgdim">Manual override set · BRK-1007 · 04:12</div>
                </div>
                <Badge tone="info">MANUAL</Badge>
              </li>
            </ul>
          </CardBody>
        </Card>
      </div>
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
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex items-center justify-between"><span className="text-fgdim">{k}</span><span className="mono-tab">{v}</span></div>;
}

type EffectiveConfig = { key: string; effectiveValue: string; effectiveTier: string };

function Mt5ConnectorStatusCard() {
  const { data: configs } = useApi<EffectiveConfig[]>("/api/config/system");
  const get = (k: string, fb: string) => configs?.find(c => c.key === k)?.effectiveValue ?? fb;
  const moduleOn = get("mt5_connector_enabled", "false") === "true";
  const prodEligible = get("mt5_connector_prod_eligible", "false") === "true";
  return (
    <Card>
      <CardHeader
        title="MT5 Connector"
        subtitle="Adapter for MetaTrader 5 connector. Module + PROD eligibility are governed by master switches."
        right={
          <div className="flex gap-2">
            <Badge tone={moduleOn ? "good" : "warn"}>{moduleOn ? "MODULE ON" : "MODULE OFF"}</Badge>
            <Badge tone={prodEligible ? "good" : "bad"}>{prodEligible ? "PROD ELIGIBLE" : "PROD BLOCKED"}</Badge>
          </div>
        }
      />
      <CardBody className="grid gap-3 lg:grid-cols-2">
        <div className="rounded border border-line bg-ink-900 p-3">
          <div className="flex items-center gap-2 text-sm font-medium text-fg">
            <Plug className="h-4 w-4 text-brand-400" /> Module Status
          </div>
          <div className="mt-1 text-2xs text-fgdim">
            Toggle <code>mt5_connector_enabled</code> in Master Controls. When OFF the adapter is registered
            but reports <code>config-blocked</code> on health probes — quotes never silently fall back.
          </div>
          <div className="mt-2 text-2xs">
            Provider key: <span className="mono-tab text-fg">mt5-connector</span>
          </div>
        </div>
        <div className="rounded border border-line bg-ink-900 p-3">
          <div className="flex items-center gap-2 text-sm font-medium text-fg">
            <Cable className="h-4 w-4 text-brand-400" /> Production Eligibility
          </div>
          <div className="mt-1 text-2xs text-fgdim">
            Toggle <code>mt5_connector_prod_eligible</code> in Master Controls. While OFF the twelve-only
            production lock rejects any feed-binding or runtime resolve targeting <code>mt5-connector</code>.
          </div>
          <div className="mt-2 text-2xs">
            Status: <span className={prodEligible ? "text-good" : "text-fgdim"}>{prodEligible ? "permitted in PROD" : "twelve-only law in effect"}</span>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
