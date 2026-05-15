"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, apiPost, ApiError } from "@/lib/api-client";
import { Settings2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { CredentialPanel } from "@/components/credentials/credential-panel";
import { FeedProviderRuntimeConfigEditor } from "@/components/feed-provider/runtime-config-editor";
import { CapabilityFlagsEditor } from "@/components/governance/capability-flags-editor";
import type { FeedConnectionTestResult } from "@/lib/api-types";

const FEED_PROVIDER_KEY_OPTIONS = ["twelve-data", "mt5-connector", "internal-simulated"];

type Binding = {
  id: string; tenantId: string; providerId: string;
  override: string | null; priority: number; enabled: boolean;
  tenant?: { id: string; name: string; region: string } | null;
};
type FeedProvider = {
  id: string; name: string; mode: string;
  latencyMs: number; uptimePct: string | number; tickDelayMs: number;
  symbols: number; state: string; qualityScore: number;
  bindings?: Binding[];
  // Credential governance — server-sanitized.
  providerKey?: string | null;
  credentialRef?: string | null;
  credentialUpdatedAt?: string | null;
  /** True when server has EITHER an inline-encrypted secret OR a credentialRef pointer. */
  credentialSet?: boolean;
  runtimeConfig?: Record<string, unknown> | null;
  capabilityFlags?: Record<string, unknown> | null;
  enabled?: boolean;
  lastConnectionTestAt?: string | null;
  lastConnectionTestStatus?: string | null;
  lastConnectionTestDetail?: string | null;
};

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [fp, setFp] = React.useState<FeedProvider | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [policyForm, setPolicyForm] = React.useState({ tickDelayTrigger: "25", errorRateTrigger: "2", heartbeatMissed: "3", cooldown: "180" });
  const [editBinding, setEditBinding] = React.useState<Binding | null>(null);
  const [bindForm, setBindForm] = React.useState({ priority: 1, enabled: true, override: "" });
  const [flash, setFlash] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<FeedProvider>(`/api/feed-providers/${id}`).then(setFp).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);

  React.useEffect(() => {
    if (editBinding) {
      setBindForm({ priority: editBinding.priority, enabled: editBinding.enabled, override: editBinding.override ?? "" });
    }
  }, [editBinding]);

  if (err && !fp) return <div className="p-4 text-bad">{err}</div>;
  if (!fp) return <div className="p-4 text-fgdim">Loading…</div>;

  const stateTone =
    fp.state === "RUNNING" ? "good" :
    fp.state === "DEGRADED" || fp.state === "FAILOVER_ACTIVE" ? "warn" : "bad";
  const qTone = fp.qualityScore >= 90 ? "good" : fp.qualityScore >= 75 ? "warn" : "bad";

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Trading Infrastructure", "Feed & Bridge Layer", fp.id]}
        title={fp.name}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}><Settings2 className="mr-1 h-3 w-3" /> Settings</Button>
            <Button size="sm" variant="outline" onClick={() => alert(`Health Timeline for ${fp.name} — showing last 7d`)}>Health Timeline</Button>
            <Button size="sm" variant="outline" onClick={() => router.back()}>Back</Button>
          </div>
        }
      />

      <div className="grid grid-cols-4 gap-2">
        <Stat label="State" value={<Badge tone={stateTone}>{fp.state.replace("_", " ")}</Badge>} />
        <Stat label="Latency" value={`${fp.latencyMs} ms`} />
        <Stat label="Tick Δ" value={`${fp.tickDelayMs} ms`} />
        <Stat label="Quality" value={<Badge tone={qTone}>{fp.qualityScore}</Badge>} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Provider" />
          <CardBody className="text-xs">
            <Row k="ID" v={fp.id} />
            <Row k="Mode" v={<Badge tone="info">{fp.mode}</Badge>} />
            <Row k="Uptime 30d" v={`${fp.uptimePct}%`} />
            <Row k="Symbols" v={fp.symbols} />
            <Row k="Connected tenants" v={fp.bindings?.length ?? 0} />
            <Row k="Provider key" v={<span className="mono-tab">{fp.providerKey ?? "—"}</span>} />
            <Row
              k="Credential"
              v={
                // `credentialSet` covers inline-encrypted secrets too; fall
                // back to `credentialRef` for older API builds.
                (fp.credentialSet || fp.credentialRef)
                  ? <Badge tone={fp.enabled === false ? "warn" : "good"}>{fp.enabled === false ? "SET · DISABLED" : "SET"}</Badge>
                  : <Badge tone="bad">NOT SET</Badge>
              }
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Failover Policy" subtitle="Provider-level defaults (tenant may override)" />
          <CardBody className="space-y-1 text-xs">
            <Row k="Trigger: tick_delay" v="> 25 ms" />
            <Row k="Trigger: error_rate" v="> 2%" />
            <Row k="Trigger: heartbeat" v="missing 3 intervals" />
            <Row k="Cooldown" v="180 s" />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Credential & Connection" subtitle="Adapter selector, credential reference, and live connection check" />
        <CardBody>
          <CredentialPanel
            resourceLabel={fp.name}
            providerKey={fp.providerKey ?? null}
            providerKeyOptions={FEED_PROVIDER_KEY_OPTIONS}
            credentialRef={fp.credentialRef ?? null}
            credentialUpdatedAt={fp.credentialUpdatedAt ?? null}
            enabled={fp.enabled}
            lastTest={{
              at: fp.lastConnectionTestAt ?? null,
              status: fp.lastConnectionTestStatus ?? null,
              detail: fp.lastConnectionTestDetail ?? null,
            }}
            canEdit
            onSave={async ({ providerKey, credentialRef }) => {
              await apiPatch(`/api/feed-providers/${fp.id}`, {
                providerKey: providerKey ?? undefined,
                credentialRef: credentialRef ?? null,
              });
              // Re-fetch so credentialUpdatedAt / lastTest reflect the new state.
              const fresh = await apiGet<FeedProvider>(`/api/feed-providers/${fp.id}`);
              setFp(fresh);
              setFlash(`Credential reference updated for ${fp.name}`);
            }}
            onTest={async () => {
              const r = await apiPost<FeedConnectionTestResult>(`/api/feed-providers/${fp.id}/connection-test`, {});
              const fresh = await apiGet<FeedProvider>(`/api/feed-providers/${fp.id}`);
              setFp(fresh);
              setFlash(r.ok ? `Connection OK: ${fp.name}` : `Connection ${r.status}: ${r.detail}`);
              return r;
            }}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Runtime Configuration"
          subtitle="Provider-specific probe settings (baseUrl / probe symbol / timeouts / aliases)"
        />
        <CardBody>
          <FeedProviderRuntimeConfigEditor
            providerKey={fp.providerKey ?? null}
            value={fp.runtimeConfig ?? null}
            canEdit
            onSave={async (next) => {
              await apiPatch(`/api/feed-providers/${fp.id}`, { runtimeConfig: next });
              const fresh = await apiGet<FeedProvider>(`/api/feed-providers/${fp.id}`);
              setFp(fresh);
              setFlash(`Runtime configuration saved for ${fp.name}`);
            }}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Capability Flags"
          subtitle="Free-form feature toggles & adapter capability declarations"
        />
        <CardBody>
          <CapabilityFlagsEditor
            label="Feed provider capability flags"
            value={fp.capabilityFlags ?? null}
            canEdit
            hint={<>Common FP flags: <span className="mono-tab">supportsLevel2</span>, <span className="mono-tab">supportsTrades</span>, <span className="mono-tab">supportsHistoricBars</span>, <span className="mono-tab">requiresApiKey</span>.</>}
            onSave={async (next) => {
              await apiPatch(`/api/feed-providers/${fp.id}`, { capabilityFlags: next });
              const fresh = await apiGet<FeedProvider>(`/api/feed-providers/${fp.id}`);
              setFp(fresh);
              setFlash(`Capability flags saved for ${fp.name}`);
            }}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Tenant Bindings"
          subtitle={fp.bindings && fp.bindings.length > 0 ? `${fp.bindings.length} active` : "No bindings"}
        />
        <CardBody className="p-0">
          {fp.bindings && fp.bindings.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Tenant</th>
                  <th className="p-2 text-left">Region</th>
                  <th className="p-2 text-left">Override</th>
                  <th className="p-2 text-left">Priority</th>
                  <th className="p-2 text-left">Enabled</th>
                  <th className="p-2 text-right"></th>
                </tr>
              </thead>
              <tbody>
                {fp.bindings.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link className="text-brand-400 hover:underline" href={`/tenants/${b.tenantId}`}>{b.tenant?.name ?? b.tenantId}</Link></td>
                    <td className="p-2 text-fgdim">{b.tenant?.region ?? "—"}</td>
                    <td className="p-2">{b.override ? <Badge tone="warn">{b.override}</Badge> : <span className="text-fgdim">—</span>}</td>
                    <td className="p-2 mono-tab">{b.priority}</td>
                    <td className="p-2"><Badge tone={b.enabled ? "good" : "neutral"}>{b.enabled ? "ON" : "OFF"}</Badge></td>
                    <td className="p-2 text-right">
                      <button onClick={() => setEditBinding(b)} className="rounded p-1 text-fgdim hover:bg-brand-500/10 hover:text-brand-300 transition-colors" title="Binding Settings">
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">No tenants bound to this provider.</div>
          )}
        </CardBody>
      </Card>

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={`Failover Policy — ${fp.name}`} width={480}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiPatch(`/api/feed-providers/${fp.id}`, { failoverPolicy: policyForm });
            setFlash(`Failover policy updated for ${fp.name}`); setSettingsOpen(false);
          } catch (err) { setFlash(err instanceof ApiError ? err.message : "Failed to save policy"); }
        }} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-fgdim"><div className="mb-1">Tick Delay Trigger (ms)</div>
              <input type="number" value={policyForm.tickDelayTrigger} onChange={(e) => setPolicyForm(f => ({ ...f, tickDelayTrigger: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Error Rate Trigger (%)</div>
              <input type="number" step="0.5" value={policyForm.errorRateTrigger} onChange={(e) => setPolicyForm(f => ({ ...f, errorRateTrigger: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Heartbeat Missed</div>
              <input type="number" value={policyForm.heartbeatMissed} onChange={(e) => setPolicyForm(f => ({ ...f, heartbeatMissed: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Cooldown (sec)</div>
              <input type="number" value={policyForm.cooldown} onChange={(e) => setPolicyForm(f => ({ ...f, cooldown: e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setSettingsOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Policy</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editBinding} onClose={() => setEditBinding(null)} title={`Binding Settings — ${editBinding?.tenant?.name ?? editBinding?.tenantId ?? ""}`} width={420}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!editBinding) return;
          try {
            await apiPatch(`/api/feed-providers/${fp.id}/bindings/${editBinding.id}`, bindForm);
            setFlash(`Binding updated for ${editBinding.tenant?.name ?? editBinding.tenantId}`); setEditBinding(null);
          } catch (err) { setFlash(err instanceof ApiError ? err.message : "Failed to update binding"); }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">Tenant</div><Input value={editBinding?.tenant?.name ?? editBinding?.tenantId ?? ""} disabled className="opacity-60" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-fgdim"><div className="mb-1">Priority</div>
              <input type="number" min="1" max="10" value={bindForm.priority} onChange={(e) => setBindForm(f => ({ ...f, priority: +e.target.value }))} className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg focus:outline-none" />
            </label>
            <label className="block text-xs text-fgdim"><div className="mb-1">Enabled</div>
              <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={String(bindForm.enabled)} onChange={(e) => setBindForm(f => ({ ...f, enabled: e.target.value === "true" }))}>
                <option value="true">ON</option>
                <option value="false">OFF</option>
              </select>
            </label>
          </div>
          <label className="block text-xs text-fgdim"><div className="mb-1">Override Policy</div>
            <select className="w-full rounded border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg" value={bindForm.override} onChange={(e) => setBindForm(f => ({ ...f, override: e.target.value }))}>
              <option value="">None (inherit provider default)</option>
              <option value="FORCE_PRIMARY">Force Primary</option>
              <option value="FORCE_STANDBY">Force Standby</option>
              <option value="DISABLED">Disabled</option>
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditBinding(null)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Binding</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded border border-line bg-ink-800 p-3">
      <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">{label}</div>
      <div className="mono-tab mt-1 text-lg font-semibold text-fg">{value}</div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
