"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Audit = {
  id: string; action: string; targetType: string; targetId: string;
  actor: string; role: string | null;
  severity: "INFO" | "WARN" | "CRIT"; createdAt: string;
};

const SEVERITIES = ["ALL", "INFO", "WARN", "CRIT"] as const;

export default function Page() {
  const [rows, setRows] = React.useState<Audit[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [sev, setSev] = React.useState<(typeof SEVERITIES)[number]>("ALL");

  const load = React.useCallback(() => {
    apiGet<Audit[]>("/api/audit?limit=200").then(setRows).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  React.useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const filtered = (rows ?? []).filter((r) => sev === "ALL" || r.severity === sev);
  const critCount = (rows ?? []).filter((r) => r.severity === "CRIT").length;
  const warnCount = (rows ?? []).filter((r) => r.severity === "WARN").length;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Command Center", "Activity Feed"]} title="Activity Feed" actions={<Badge tone="neutral">Live · 5s poll</Badge>} />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad text-xs">{err}</div>}

      <div className="grid grid-cols-4 gap-3">
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">Events</div><div className="text-lg mono-tab">{rows?.length ?? 0}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">CRIT</div><div className="text-lg mono-tab text-bad">{critCount}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">WARN</div><div className="text-lg mono-tab text-warn">{warnCount}</div></CardBody></Card>
        <Card><CardBody className="p-3"><div className="text-2xs uppercase text-fgdim">INFO</div><div className="text-lg mono-tab">{(rows?.length ?? 0) - critCount - warnCount}</div></CardBody></Card>
      </div>

      <Card>
        <CardHeader
          title="Operator Events"
          subtitle="Sorted most-recent first · filter by severity"
          right={
            <div className="flex gap-1">
              {SEVERITIES.map((s) => (
                <button key={s} onClick={() => setSev(s)} className={`text-2xs px-2 py-1 rounded border ${sev === s ? "border-brand-400 text-brand-400" : "border-line text-fgdim"}`}>{s}</button>
              ))}
            </div>
          }
        />
        <CardBody className="p-0">
          {rows === null ? <div className="p-4 text-xs text-fgdim">Loading…</div> : filtered.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No events.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase text-fgdim">
                <tr><th className="p-2 text-left">When</th><th className="p-2 text-left">Actor</th><th className="p-2 text-left">Role</th><th className="p-2 text-left">Action</th><th className="p-2 text-left">Target</th><th className="p-2 text-left">Severity</th></tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id} className="border-b border-line last:border-none">
                    <td className="p-2 mono-tab text-fgdim">{new Date(a.createdAt).toLocaleString()}</td>
                    <td className="p-2">{a.actor ?? "system"}</td>
                    <td className="p-2 mono-tab text-fgdim">{a.role ?? "—"}</td>
                    <td className="p-2 mono-tab">{a.action}</td>
                    <td className="p-2 text-fgdim"><Link href={`/risk/log/${a.id}`} className="hover:underline">{a.targetType}/{a.targetId}</Link></td>
                    <td className="p-2"><Badge tone={a.severity === "CRIT" ? "bad" : a.severity === "WARN" ? "warn" : "info"}>{a.severity}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
