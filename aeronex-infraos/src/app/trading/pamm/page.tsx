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
          const ct = rows.find((r) => r.key === "PAMM_MAM");
          if (ct) map[t.id] = ct.effectiveState;
        } catch { /* ignore */ }
      }));
      setStates(map);
    }).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const enabled = Object.values(states).filter((s) => s === "ENABLED").length;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trading Infrastructure", "PAMM / MAM Infrastructure"]} title="PAMM / MAM Infrastructure" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Tenants Enabled</div><div className="text-lg mono-tab">{enabled}/{tenants.length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Allocation Models</div><div className="text-lg mono-tab">3</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Fee Templates</div><div className="text-lg mono-tab">4</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Settlement Cycles</div><div className="text-lg mono-tab">3</div></CardBody></Card>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Allocation Rule Templates" subtitle="How master returns flow to investors" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              <li className="px-3 py-2"><b>Proportional</b> — each investor share ∝ equity at window open</li>
              <li className="px-3 py-2"><b>Balance-weighted</b> — rebalances each settlement cycle</li>
              <li className="px-3 py-2"><b>Lot-scaled</b> — scales lot size to each sub-account</li>
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Manager Fee Templates" />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-xs">
              <li className="px-3 py-2"><b>Flat management</b> — 2% p.a. on AUM</li>
              <li className="px-3 py-2"><b>Performance fee</b> — 20% of profits above HWM</li>
              <li className="px-3 py-2"><b>Hybrid 2/20</b> — 2% + 20% performance</li>
              <li className="px-3 py-2"><b>Tiered performance</b> — 10 / 20 / 30% by band</li>
            </ul>
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Investor Statement Templates" />
          <CardBody className="text-xs space-y-1">
            <Row k="Monthly NAV" v="Opening equity · P/L · Fees · Closing equity" />
            <Row k="Quarterly summary" v="Return · Sharpe · Max DD · Fee breakdown" />
            <Row k="Annual K-1" v="Full return stack + disclosures" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Settlement Schedule" />
          <CardBody className="text-xs space-y-1">
            <Row k="Daily" v="End-of-day NAV strike · next-day booking" />
            <Row k="Weekly" v="Friday close strike · Monday booking" />
            <Row k="Monthly" v="Last business day strike · T+3 booking" />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Tenant Enablement Matrix" subtitle="Per-tenant PAMM_MAM state · flip in /config/flags" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
              <tr><th className="p-2 text-left">Tenant</th><th className="p-2 text-left">Env</th><th className="p-2 text-left">State</th><th className="p-2 text-right">Action</th></tr>
            </thead>
            <tbody>
              {tenants.map((t) => {
                const s = states[t.id] ?? "DISABLED";
                const tone: "good" | "warn" | "bad" | "neutral" = s === "ENABLED" ? "good" : s === "RESTRICTED" ? "warn" : s === "HIDDEN" ? "neutral" : "bad";
                return (
                  <tr key={t.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2"><Link href={`/tenants/${t.id}`} className="text-brand-400 hover:underline">{t.name}</Link></td>
                    <td className="p-2 mono-tab">{t.environment}</td>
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

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between border-b border-line py-1 last:border-none"><span className="text-fgdim">{k}</span><span>{v}</span></div>;
}
