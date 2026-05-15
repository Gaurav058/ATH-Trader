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
import { LpRuntimeConfigEditor } from "@/components/lp/runtime-config-editor";
import { CapabilityFlagsEditor } from "@/components/governance/capability-flags-editor";
import { LpConnectionTestHistory } from "@/components/lp/connection-test-history";
import type { LpConnectionTestResult } from "@/lib/api-types";

const LP_PROVIDER_KEY_OPTIONS = ["fastforex", "fix-onezero", "fix-citadel", "fix-truefx", "fix-lmax", "rest-generic"];

type LpBinding = {
  id: string;
  tenantId: string;
  lpId: string;
  routePolicy: string;
  executionMode: string | null;
  isActive?: boolean;
  tenant?: { id: string; name: string } | null;
};

type LpRecord = {
  id: string;
  name: string;
  region: string;
  environment: string;
  bridge: string;
  state: string;
  avgSpread: string | number;
  rejectRate: string | number;
  slippageBps: string | number;
  routePolicies: number;
  bindings?: LpBinding[];
  // Credential governance
  enabled?: boolean;
  providerKey?: string | null;
  credentialRef?: string | null;
  credentialUpdatedAt?: string | null;
  /** True when server has EITHER an inline-encrypted secret OR a credentialRef pointer. */
  credentialSet?: boolean;
  runtimeConfig?: Record<string, unknown> | null;
  capabilityFlags?: Record<string, unknown> | null;
  lastConnectionTestAt?: string | null;
  lastConnectionTestStatus?: string | null;
  lastConnectionTestDetail?: string | null;
};

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [lp, setLp] = React.useState<LpRecord | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [flash, setFlash] = React.useState<string | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const [editForm, setEditForm] = React.useState({
    name: "", region: "Global", bridge: "FIX_4_4",
  });
  // Bumps every time we want the history panel to refetch — after running a
  // probe, after saving credentials (which can change the next probe outcome).
  const [historyTick, setHistoryTick] = React.useState(0);

  React.useEffect(() => {
    apiGet<LpRecord>(`/api/lps/${id}`)
      .then(setLp)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  React.useEffect(() => { if (flash) { const t = setTimeout(() => setFlash(null), 3500); return () => clearTimeout(t); } }, [flash]);

  React.useEffect(() => {
    if (lp && editOpen) {
      setEditForm({
        name: lp.name ?? "",
        region: lp.region ?? "Global",
        bridge: lp.bridge ?? "FIX_4_4",
      });
    }
  }, [lp, editOpen]);

  if (err && !lp) return <div className="p-4 text-bad">{err}</div>;
  if (!lp) return <div className="p-4 text-fgdim">Loading…</div>;

  const stateTone =
    lp.state === "RUNNING" ? "good" :
    lp.state === "DEGRADED" || lp.state === "FAILOVER_ACTIVE" ? "warn" : "bad";

  return (
    <div className="space-y-3 p-4">
      {flash && <div className="fixed bottom-4 right-4 z-[200] rounded border border-line bg-ink-700 px-4 py-2 text-xs text-fg shadow-xl">{flash}</div>}
      <PageHeader
        crumbs={["Trading Infrastructure", "Liquidity Bridge & LP Management", lp.id]}
        title={lp.name}
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}><Settings2 className="mr-1 h-3 w-3" /> Settings</Button>
            <Button size="sm" variant="outline" onClick={() => router.back()}>Back</Button>
          </div>
        }
      />

      <div className="grid grid-cols-4 gap-2">
        <Stat label="State" value={<Badge tone={stateTone}>{lp.state.replace("_", " ")}</Badge>} />
        <Stat label="Avg Spread" value={String(lp.avgSpread)} />
        <Stat label="Reject %" value={`${lp.rejectRate}%`} />
        <Stat label="Slippage" value={`${lp.slippageBps} bps`} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Provider" />
          <CardBody className="text-xs">
            <Row k="ID" v={lp.id} />
            <Row k="Region" v={lp.region} />
            <Row k="Environment" v={<Badge tone={lp.environment === "PROD" ? "bad" : "warn"}>{lp.environment}</Badge>} />
            <Row k="Bridge" v={<Badge tone="info">{lp.bridge}</Badge>} />
            <Row k="Route policies" v={lp.routePolicies} />
            <Row k="Bound tenants" v={lp.bindings?.length ?? 0} />
            <Row k="Provider key" v={<span className="mono-tab">{lp.providerKey ?? "—"}</span>} />
            <Row
              k="Credential"
              v={
                (lp.credentialSet || lp.credentialRef)
                  ? <Badge tone="good">SET</Badge>
                  : <Badge tone="bad">NOT SET</Badge>
              }
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Health" subtitle="LP bridge health snapshot" />
          <CardBody className="space-y-1 text-xs">
            <Row k="State" v={<Badge tone={stateTone}>{lp.state.replace("_", " ")}</Badge>} />
            <Row k="Enabled" v={<Badge tone={lp.enabled === false ? "bad" : "good"}>{lp.enabled === false ? "OFF" : "ON"}</Badge>} />
            <Row k="Last connection test" v={lp.lastConnectionTestAt ? new Date(lp.lastConnectionTestAt).toLocaleString() : "—"} />
            <Row k="Last test status" v={lp.lastConnectionTestStatus ?? "—"} />
            <Row k="Credential rotated" v={lp.credentialUpdatedAt ? new Date(lp.credentialUpdatedAt).toLocaleString() : "—"} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Credential & Connection" subtitle="Adapter selector, credential reference, and live connection check" />
        <CardBody>
          <CredentialPanel
            resourceLabel={`${lp.name} (${lp.id})`}
            providerKey={lp.providerKey ?? null}
            providerKeyOptions={LP_PROVIDER_KEY_OPTIONS}
            credentialRef={lp.credentialRef ?? null}
            credentialUpdatedAt={lp.credentialUpdatedAt ?? null}
            enabled={lp.enabled}
            lastTest={{
              at: lp.lastConnectionTestAt ?? null,
              status: lp.lastConnectionTestStatus ?? null,
              detail: lp.lastConnectionTestDetail ?? null,
            }}
            canEdit
            onSave={async ({ providerKey, credentialRef }) => {
              await apiPatch(`/api/lps/${lp.id}`, {
                providerKey: providerKey ?? null,
                credentialRef: credentialRef ?? null,
              });
              const fresh = await apiGet<LpRecord>(`/api/lps/${lp.id}`);
              setLp(fresh);
              setFlash(`Credential reference updated for ${lp.name}`);
            }}
            onTest={async () => {
              const r = await apiPost<LpConnectionTestResult>(`/api/lps/${lp.id}/connection-test`, {});
              const fresh = await apiGet<LpRecord>(`/api/lps/${lp.id}`);
              setLp(fresh);
              setHistoryTick((t) => t + 1);
              setFlash(r.ok ? `Connection OK: ${lp.name}` : `Connection ${r.status}: ${r.detail}`);
              return r;
            }}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Runtime Configuration"
          subtitle="Bridge-specific probe settings (host/port/compIDs for FIX, pingUrl/auth for REST)"
        />
        <CardBody>
          <LpRuntimeConfigEditor
            bridge={lp.bridge as "FIX_4_4" | "FIX_5_0" | "PROPRIETARY" | "REST"}
            value={lp.runtimeConfig ?? null}
            canEdit
            onSave={async (next) => {
              await apiPatch(`/api/lps/${lp.id}`, { runtimeConfig: next });
              const fresh = await apiGet<LpRecord>(`/api/lps/${lp.id}`);
              setLp(fresh);
              setFlash(`Runtime configuration saved for ${lp.name}`);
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
            label="LP capability flags"
            value={lp.capabilityFlags ?? null}
            canEdit
            hint={<>Common LP flags: <span className="mono-tab">supportsResting</span>, <span className="mono-tab">supportsIOC</span>, <span className="mono-tab">supportsAggregation</span>, <span className="mono-tab">disableDuringRollover</span>.</>}
            onSave={async (next) => {
              await apiPatch(`/api/lps/${lp.id}`, { capabilityFlags: next });
              const fresh = await apiGet<LpRecord>(`/api/lps/${lp.id}`);
              setLp(fresh);
              setFlash(`Capability flags saved for ${lp.name}`);
            }}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Connection Test History"
          subtitle="Append-only timeline of LP probe outcomes — latest 20, newest first"
        />
        <CardBody>
          <LpConnectionTestHistory lpId={lp.id} refreshSignal={historyTick} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Tenant Bindings"
          subtitle={lp.bindings && lp.bindings.length > 0 ? `${lp.bindings.length} active` : "No bindings"}
        />
        <CardBody className="p-0">
          {lp.bindings && lp.bindings.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Tenant</th>
                  <th className="p-2 text-left">Route Policy</th>
                  <th className="p-2 text-left">Execution Mode</th>
                  <th className="p-2 text-left">Active</th>
                </tr>
              </thead>
              <tbody>
                {lp.bindings.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2">
                      <Link className="text-brand-400 hover:underline" href={`/tenants/${b.tenantId}`}>
                        {b.tenant?.name ?? b.tenantId}
                      </Link>
                    </td>
                    <td className="p-2"><Badge tone="info">{b.routePolicy}</Badge></td>
                    <td className="p-2">
                      {b.executionMode
                        ? <Badge tone="warn">{b.executionMode}</Badge>
                        : <span className="text-fgdim">inherit</span>}
                    </td>
                    <td className="p-2">
                      <Badge tone={b.isActive === false ? "bad" : "good"}>{b.isActive === false ? "OFF" : "ON"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">No tenants bound to this LP.</div>
          )}
        </CardBody>
      </Card>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`LP Settings — ${lp.name}`} width={520}>
        <form onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiPatch(`/api/lps/${lp.id}`, {
              name: editForm.name,
              region: editForm.region,
              bridge: editForm.bridge,
            });
            const fresh = await apiGet<LpRecord>(`/api/lps/${lp.id}`);
            setLp(fresh);
            setFlash(`Settings saved for ${lp.name}`);
            setEditOpen(false);
          } catch (err) { setFlash(err instanceof ApiError ? err.message : "Failed to save LP settings"); }
        }} className="space-y-3">
          <label className="block text-xs text-fgdim"><div className="mb-1">LP ID</div><Input value={lp.id} disabled className="opacity-60" /></label>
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
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" variant="brand">Save Settings</Button>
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
