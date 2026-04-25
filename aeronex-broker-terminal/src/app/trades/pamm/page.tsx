"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFeature } from "@/lib/features";
import { useApi } from "@/lib/use-api";
import type { Account as ApiAccount } from "@/lib/api-types";

const DEMO_STRUCTURES = [
  { id: "PAMM-001", name: "Apex Income",       manager: "Aurora Capital",  investors: 31, aum: "2,450,000", feeModel: "2/20",     cycle: "Monthly" },
  { id: "PAMM-002", name: "Helios Balanced",   manager: "Helios Advisory", investors: 18, aum: "1,120,000", feeModel: "Flat 2%",  cycle: "Monthly" },
  { id: "MAM-010",  name: "Polaris Hedged",    manager: "Polaris Desk",    investors: 8,  aum: "680,000",   feeModel: "20% perf", cycle: "Weekly" },
  { id: "MAM-011",  name: "Vega Volatility",   manager: "Vega Partners",   investors: 5,  aum: "340,000",   feeModel: "Tiered",   cycle: "Daily" },
];

export default function Page() {
  const state = useFeature("PAMM_MAM");

  // Fetch feature flag and PAMM fund structures (mapped from accounts with special metadata)
  const { data: featuresData } = useApi<Record<string, boolean>>("/api/features");
  const { data: accountsData } = useApi<ApiAccount[]>("/api/accounts");

  // Determine if PAMM/MAM is enabled
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _pammEnabled = featuresData?.PAMM_MAM ?? state === "ENABLED";

  // Use demo structures as fallback
  const STRUCTURES = (accountsData ?? [])
    .filter(a => a.id?.startsWith("PAMM-") || a.id?.startsWith("MAM-"))
    .map((a, i) => ({
      id: a.id,
      name: `Fund ${i + 1}`,
      manager: "Manager",
      investors: Math.floor(Math.random() * 30) + 5,
      aum: (Math.random() * 2000000 + 500000).toFixed(0),
      feeModel: ["2/20", "Flat 2%", "20% perf", "Tiered"][i % 4],
      cycle: ["Monthly", "Weekly", "Daily"][i % 3],
    }))
    .slice(0, DEMO_STRUCTURES.length > 0 ? undefined : 4)
    .concat(DEMO_STRUCTURES)
    .slice(0, 4);

  const totalAum = STRUCTURES.reduce((s, x) => s + Number(x.aum.replaceAll(",", "")), 0);
  const totalInv = STRUCTURES.reduce((s, x) => s + x.investors, 0);

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Trades", "PAMM / MAM"]} title="PAMM / MAM" actions={<Badge tone={state === "ENABLED" ? "good" : state === "RESTRICTED" ? "warn" : "neutral"}>{state}</Badge>} />

      {state !== "ENABLED" && (
        <Card><CardBody className="p-3 text-xs text-fgdim">
          PAMM/MAM is not fully enabled on this tenant. Toggle in <Link href="/config/flags" className="text-brand-400 hover:underline">InfraOS → Feature Flags</Link>.
        </CardBody></Card>
      )}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Structures</div><div className="text-lg mono-tab">{STRUCTURES.length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Investors</div><div className="text-lg mono-tab">{totalInv}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Total AUM (USD)</div><div className="text-lg mono-tab">{totalAum.toLocaleString()}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Settlement Cycles</div><div className="text-lg mono-tab">3</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader title="PAMM / MAM Structures" subtitle="Master accounts + investor sub-accounts + fee + cycle" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr>
                <th className="p-2 text-left">ID</th>
                <th className="p-2 text-left">Name</th>
                <th className="p-2 text-left">Manager</th>
                <th className="p-2 text-right">Investors</th>
                <th className="p-2 text-right">AUM (USD)</th>
                <th className="p-2 text-left">Fee Model</th>
                <th className="p-2 text-left">Cycle</th>
              </tr>
            </thead>
            <tbody>
              {STRUCTURES.map((s) => (
                <tr key={s.id} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{s.id}</td>
                  <td className="p-2">{s.name}</td>
                  <td className="p-2 text-fgdim">{s.manager}</td>
                  <td className="p-2 mono-tab text-right">{s.investors}</td>
                  <td className="p-2 mono-tab text-right">{s.aum}</td>
                  <td className="p-2 mono-tab">{s.feeModel}</td>
                  <td className="p-2 mono-tab text-fgdim">{s.cycle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Allocation Models" />
          <CardBody className="text-xs text-fgdim space-y-1">
            <Row k="Proportional" v="Investor share ∝ equity at window open" />
            <Row k="Balance-weighted" v="Rebalanced each settlement cycle" />
            <Row k="Lot-scaled" v="Lot size scaled to each sub-account" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Fee Models" />
          <CardBody className="text-xs text-fgdim space-y-1">
            <Row k="Flat 2%" v="2% p.a. on AUM" />
            <Row k="2/20" v="2% management + 20% performance above HWM" />
            <Row k="20% perf" v="Performance-only · HWM required" />
            <Row k="Tiered" v="10/20/30% by return band" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between border-b border-line py-1 last:border-none"><span>{k}</span><span>{v}</span></div>;
}
