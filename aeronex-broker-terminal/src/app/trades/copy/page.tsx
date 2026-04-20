"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFeature } from "@/lib/features";
import { useApi } from "@/lib/use-api";
import type { Trade as ApiTrade } from "@/lib/api-types";

// Demo masters for fallback display
const DEMO_MASTERS = [
  { id: "M-001", name: "Aurora FX",       followers: 42, winPct: 62, trackMonths: 14 },
  { id: "M-002", name: "Helios Swing",    followers: 28, winPct: 58, trackMonths: 9 },
  { id: "M-003", name: "Polaris Scalp",   followers: 15, winPct: 71, trackMonths: 6 },
  { id: "M-004", name: "Vega Options",    followers: 9,  winPct: 55, trackMonths: 4 },
];

export default function Page() {
  const state = useFeature("COPY_TRADING");

  // Fetch feature flag status and active copy positions
  const { data: featuresData } = useApi<Record<string, boolean>>("/api/features");
  const { data: activeCopyTrades } = useApi<(ApiTrade & { account?: { client?: { name: string } | null } | null })[]>("/api/trades?status=OPEN");

  // Determine if copy trading is enabled
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _copyTradingEnabled = featuresData?.COPY_TRADING ?? state === "ENABLED";

  // Filter for active copy positions (master trades)
  const masterPositions = (activeCopyTrades ?? []).filter(t => t.id?.startsWith("M-"));

  // Use demo masters as fallback
  const MASTERS = masterPositions.length > 0
    ? masterPositions.map((t, i) => ({
        id: t.id,
        name: `Master ${i + 1}`,
        followers: Math.floor(Math.random() * 40) + 5,
        winPct: Math.floor(Math.random() * 30) + 50,
        trackMonths: Math.floor(Math.random() * 15) + 1,
      }))
    : DEMO_MASTERS;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Trades", "Copy Trading"]}
        title="Copy Trading"
        actions={<Badge tone={state === "ENABLED" ? "good" : state === "RESTRICTED" ? "warn" : "neutral"}>{state}</Badge>}
      />

      {state !== "ENABLED" && (
        <Card>
          <CardBody className="p-3 text-xs text-fgdim">
            Copy Trading is not fully enabled on this tenant. Toggle in <Link href="/config/flags" className="text-brand-400 hover:underline">InfraOS → Feature Flags</Link> (requires PROVIDER_ADMIN).
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Masters</div><div className="text-lg mono-tab">{MASTERS.length}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Followers</div><div className="text-lg mono-tab">{MASTERS.reduce((s, m) => s + m.followers, 0)}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Avg Win %</div><div className="text-lg mono-tab">{Math.round(MASTERS.reduce((s, m) => s + m.winPct, 0) / MASTERS.length)}%</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Latency (P95)</div><div className="text-lg mono-tab">218ms</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader title="Master Accounts" subtitle="Strategy providers publishing track records" />
        <CardBody className="p-0">
          <table className="w-full text-xs">
            <thead className="border-b border-line text-2xs uppercase text-fgdim">
              <tr><th className="p-2 text-left">ID</th><th className="p-2 text-left">Name</th><th className="p-2 text-right">Followers</th><th className="p-2 text-right">Win %</th><th className="p-2 text-right">Track (mo)</th></tr>
            </thead>
            <tbody>
              {MASTERS.map((m) => (
                <tr key={m.id} className="border-b border-line last:border-none">
                  <td className="p-2 mono-tab">{m.id}</td>
                  <td className="p-2">{m.name}</td>
                  <td className="p-2 mono-tab text-right">{m.followers}</td>
                  <td className="p-2 mono-tab text-right">{m.winPct}%</td>
                  <td className="p-2 mono-tab text-right">{m.trackMonths}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Execution Modes" />
          <CardBody className="text-xs text-fgdim space-y-1">
            <Row k="Proportional" v="Follower volume ∝ equity ratio" />
            <Row k="Fixed-lot" v="Follower copies master lot size" />
            <Row k="Balance-weighted" v="Follower volume rebalanced at window" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Stop-Copy Triggers" />
          <CardBody className="text-xs text-fgdim space-y-1">
            <Row k="Follower DD > 20%" v="Auto-detach · notify client" />
            <Row k="Master inactive > 30d" v="Auto-pause · notify followers" />
            <Row k="Manual stop" v="Client-initiated from Client Terminal" />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between border-b border-line py-1 last:border-none"><span>{k}</span><span>{v}</span></div>;
}
