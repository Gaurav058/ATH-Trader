"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Tenant = { id: string; name: string; environment: string; lifecycle: string };
type TenantFeatureRow = { id: string; key: string; effectiveState: "ENABLED" | "DISABLED" | "RESTRICTED" | "HIDDEN" };

export default function Page() {
  const [tenants, setTenants] = React.useState<Tenant[]>([]);
  const [states, setStates] = React.useState<Record<string, string>>({});
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Tenant[]>("/api/tenants").then(async (ts) => {
      setTenants(ts);
      const map: Record<string, string> = {};
      await Promise.all(ts.map(async (t) => {
        try {
          const rows = await apiGet<TenantFeatureRow[]>(`/api/tenants/${t.id}/features`);
          const ct = rows.find((r) => r.key === "COPY_TRADING");
          if (ct) map[t.id] = ct.effectiveState;
        } catch { /* ignore */ }
      }));
      setStates(map);
    }).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const enabled = Object.values(states).filter((s) => s === "ENABLED").length;
  const restricted = Object.values(states).filter((s) => s === "RESTRICTED").length;
  const disabled = tenants.length - enabled - restricted;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trading Infrastructure", "Copy Trading Infrastructure"]} title="Copy Trading Infrastructure" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <div className="grid grid-cols-4 gap-3">
        <Stat label="Total Tenants" value={tenants.length} tone="neutral" />
        <Stat label="Enabled" value={enabled} tone="good" />
        <Stat label="Restricted" value={restricted} tone="warn" />
        <Stat label="Disabled" value={disabled} tone="bad" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Framework" subtitle="Master / follower relationship topology" />
          <CardBody className="text-xs space-y-1">
            <Row k="Master accounts" v="Provider accounts with publishable track record" />
            <Row k="Follower accounts" v="Sub-accounts that mirror master fills" />
            <Row k="Execution modes" v="Proportional · Fixed-lot · Balance-weighted" />
            <Row k="Latency budget" v="< 250ms master fill → follower order" />
            <Row k="Stop-copy triggers" v="Follower DD · Manual stop · Master inactivity" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Templates" subtitle="Provider frameworks tenants inherit" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              {[
                { k: "Relationship", v: "Master/Follower · Signal/Copy · Strategy/Provider" },
                { k: "Fee model", v: "Performance fee · Subscription · Hybrid" },
                { k: "Disclosure", v: "Risk banner · Past-perf disclaimer · Fee disclosure" },
                { k: "Sync policy", v: "Mirror-on-open · Mirror-on-close · Rebalance" },
              ].map((x) => (
                <li key={x.k} className="flex justify-between px-3 py-2"><span className="text-fgdim">{x.k}</span><span>{x.v}</span></li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Tenant Enablement Matrix" subtitle="Per-tenant COPY_TRADING state · flip in /config/flags" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
              <tr><th className="p-2 text-left">Tenant</th><th className="p-2 text-left">Env</th><th className="p-2 text-left">Lifecycle</th><th className="p-2 text-left">State</th><th className="p-2 text-right">Action</th></tr>
            </thead>
            <tbody>
              {tenants.map((t) => {
                const s = states[t.id] ?? "DISABLED";
                const tone: "good" | "warn" | "bad" | "neutral" = s === "ENABLED" ? "good" : s === "RESTRICTED" ? "warn" : s === "HIDDEN" ? "neutral" : "bad";
                return (
                  <tr key={t.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link href={`/tenants/${t.id}`} className="text-brand-400 hover:underline">{t.name}</Link></td>
                    <td className="p-2 mono-tab">{t.environment}</td>
                    <td className="p-2 text-fgdim">{t.lifecycle}</td>
                    <td className="p-2"><Badge tone={tone}>{s}</Badge></td>
                    <td className="p-2 text-right"><Link href="/config/flags" className="text-brand-400 hover:underline">Manage</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone: "good" | "warn" | "bad" | "neutral" }) {
  return (
    <Card><CardBody className="p-3">
      <div className="text-2xs uppercase tracking-wider text-fgdim">{label}</div>
      <div className="mt-1 flex items-center gap-2"><span className="text-lg mono-tab">{value}</span><Badge tone={tone}>{tone.toUpperCase()}</Badge></div>
    </CardBody></Card>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between border-b border-line py-1 last:border-none"><span className="text-fgdim">{k}</span><span>{v}</span></div>;
}
