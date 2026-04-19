"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost, apiPatch, ApiError } from "@/lib/api-client";

type Feature = {
  id: string; key: string; name: string; description: string | null;
  category: string; defaultState: "ENABLED" | "DISABLED" | "RESTRICTED" | "HIDDEN";
  dangerous: boolean;
};
type Tenant = { id: string; name: string };
type TenantFeatureRow = Feature & {
  override: { id: string; state: string; notes?: string | null } | null;
  effectiveState: "ENABLED" | "DISABLED" | "RESTRICTED" | "HIDDEN";
};

const STATES = ["ENABLED", "DISABLED", "RESTRICTED", "HIDDEN"] as const;

export default function Page() {
  const [features, setFeatures] = React.useState<Feature[] | null>(null);
  const [tenants, setTenants] = React.useState<Tenant[] | null>(null);
  const [activeTenant, setActiveTenant] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<TenantFeatureRow[] | null>(null);
  const [filter, setFilter] = React.useState("");
  const [err, setErr] = React.useState<string | null>(null);

  const loadFeatures = React.useCallback(() => {
    apiGet<Feature[]>("/api/features").then(setFeatures).catch((e) => setErr(e instanceof ApiError ? e.message : "Failed"));
  }, []);

  React.useEffect(() => {
    loadFeatures();
    apiGet<Tenant[]>("/api/tenants")
      .then((ts) => { setTenants(ts); if (ts.length > 0) setActiveTenant(ts[0].id); })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Failed"));
  }, [loadFeatures]);

  React.useEffect(() => {
    if (!activeTenant) return;
    apiGet<TenantFeatureRow[]>(`/api/tenants/${activeTenant}/features`).then(setRows).catch((e) => setErr(e instanceof ApiError ? e.message : "Failed"));
  }, [activeTenant]);

  const reseed = async () => {
    try { await apiPost<Feature[]>("/api/features", {}); loadFeatures(); } catch (e) { setErr(e instanceof ApiError ? e.message : "Reseed failed"); }
  };

  const toggle = async (f: TenantFeatureRow, state: (typeof STATES)[number]) => {
    if (!activeTenant) return;
    try {
      await apiPatch(`/api/tenants/${activeTenant}/features`, { featureId: f.id, state });
      const fresh = await apiGet<TenantFeatureRow[]>(`/api/tenants/${activeTenant}/features`);
      setRows(fresh);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Toggle failed"); }
  };

  const filtered = (rows ?? []).filter((r) => !filter || r.key.toLowerCase().includes(filter.toLowerCase()) || r.name.toLowerCase().includes(filter.toLowerCase()));
  const byCategory = filtered.reduce((acc, r) => {
    (acc[r.category] ??= []).push(r); return acc;
  }, {} as Record<string, TenantFeatureRow[]>);

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Platform Configuration", "Feature Flags"]}
        title="Feature Flags"
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="neutral">{features?.length ?? 0} features</Badge>
            <Button size="sm" variant="outline" onClick={reseed}>Reseed catalog</Button>
          </div>
        }
      />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <Card>
        <CardHeader title="Tenant scope" subtitle="Select the tenant whose entitlements you want to edit" />
        <CardBody className="flex items-center gap-2 text-xs">
          <select
            value={activeTenant ?? ""}
            onChange={(e) => setActiveTenant(e.target.value)}
            className="rounded border border-line bg-ink-800 px-2 py-1"
          >
            {(tenants ?? []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.id})</option>)}
          </select>
          <Input placeholder="Filter features…" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-64" />
        </CardBody>
      </Card>

      {Object.keys(byCategory).length === 0 && (
        <Card><CardBody className="text-xs text-fgdim">No features loaded yet.</CardBody></Card>
      )}

      {Object.entries(byCategory).map(([cat, items]) => (
        <Card key={cat}>
          <CardHeader title={cat} subtitle={`${items.length} ${items.length === 1 ? "feature" : "features"}`} />
          <CardBody className="p-0">
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Key</th>
                  <th className="p-2 text-left">Name</th>
                  <th className="p-2 text-left">Default</th>
                  <th className="p-2 text-left">Effective</th>
                  <th className="p-2 text-right">Override</th>
                </tr>
              </thead>
              <tbody>
                {items.map((f) => (
                  <tr key={f.id} className="border-b border-line last:border-none">
                    <td className="p-2 mono-tab">
                      {f.key}
                      {f.dangerous && <Badge tone="bad" className="ml-2">DANGEROUS</Badge>}
                    </td>
                    <td className="p-2">{f.name}</td>
                    <td className="p-2"><StateBadge state={f.defaultState} /></td>
                    <td className="p-2"><StateBadge state={f.effectiveState} /></td>
                    <td className="p-2 text-right">
                      <div className="inline-flex gap-1">
                        {STATES.map((s) => (
                          <button key={s}
                            onClick={() => toggle(f, s)}
                            className={"rounded border px-2 py-0.5 text-2xs " + (f.effectiveState === s ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}

function StateBadge({ state }: { state: string }) {
  const tone: "good" | "warn" | "neutral" | "bad" =
    state === "ENABLED" ? "good" : state === "RESTRICTED" ? "warn" : state === "HIDDEN" ? "neutral" : "bad";
  return <Badge tone={tone}>{state}</Badge>;
}
