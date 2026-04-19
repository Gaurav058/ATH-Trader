"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Audit = {
  id: string; at: string; actorLabel: string;
  role: string; action: string; targetType: string; targetId: string;
  tenantId: string | null; severity: "INFO" | "WARN" | "CRIT";
};

export default function Page() {
  const [rows, setRows] = React.useState<Audit[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => {
    apiGet<Audit[]>("/api/audit?limit=200").then(setRows).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Risk & Monitoring", "Dealer / Admin Log"]} title="Dealer / Admin Log" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
      <Card>
        <CardHeader title="Operator Actions" subtitle={rows ? `${rows.length} entries` : "Loading…"} />
        <CardBody className="p-0">
          {rows && rows.length > 0 ? (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">When</th>
                  <th className="p-2 text-left">Severity</th>
                  <th className="p-2 text-left">Action</th>
                  <th className="p-2 text-left">Actor</th>
                  <th className="p-2 text-left">Target</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2 text-fgdim">{new Date(e.at).toLocaleString()}</td>
                    <td className="p-2"><Badge tone={e.severity === "CRIT" ? "bad" : e.severity === "WARN" ? "warn" : "info"}>{e.severity}</Badge></td>
                    <td className="p-2"><Link href={`/risk/log/${e.id}`} className="text-brand-400 hover:underline">{e.action}</Link></td>
                    <td className="p-2">{e.actorLabel} <span className="text-fgdim">({e.role})</span></td>
                    <td className="p-2 text-fgdim">{e.targetType} · {e.targetId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">{rows ? "No entries." : "Loading…"}</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
