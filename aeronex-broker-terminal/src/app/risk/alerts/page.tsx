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

export default function RiskAlertsPage() {
  const [rows, setRows] = React.useState<Audit[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [sev, setSev] = React.useState<"ALL" | "WARN" | "CRIT">("ALL");

  React.useEffect(() => {
    apiGet<Audit[]>("/api/audit?limit=200")
      .then((all) => setRows(all.filter((e) => e.severity !== "INFO")))
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const filtered = rows ? (sev === "ALL" ? rows : rows.filter((r) => r.severity === sev)) : null;

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Risk", "Alerts"]} title="Risk Alerts" />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}
      <Card>
        <CardHeader
          title="Risk Alerts"
          subtitle={filtered ? `${filtered.length} active` : "Loading\u2026"}
          right={
            <div className="flex gap-1 text-2xs">
              {(["ALL", "WARN", "CRIT"] as const).map((s) => (
                <button key={s} onClick={() => setSev(s)}
                  className={"rounded border px-2 py-0.5 " + (sev === s ? "border-brand-500/40 bg-brand-500/10" : "border-line bg-ink-800 hover:bg-ink-700")}>
                  {s}
                </button>
              ))}
            </div>
          }
        />
        <CardBody className="p-0">
          {filtered && filtered.length > 0 ? (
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
                {filtered.map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2 text-fgdim">{new Date(e.at).toLocaleString()}</td>
                    <td className="p-2"><Badge tone={e.severity === "CRIT" ? "bad" : "warn"}>{e.severity}</Badge></td>
                    <td className="p-2">{e.action}</td>
                    <td className="p-2 text-fgdim">{e.actorLabel}</td>
                    <td className="p-2 mono-tab">
                      <Link href={`/alerts/${e.id}`} className="text-brand-400 hover:underline">{e.targetType} \u00B7 {e.targetId.slice(0, 8)}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : filtered ? (
            <div className="p-4 text-xs text-fgdim">No risk alerts.</div>
          ) : (
            <div className="p-4 text-xs text-fgdim">Loading\u2026</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
