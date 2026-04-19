"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";
import type { AuditEntry as ApiAudit } from "@/lib/api-types";

type Audit = {
  id: string; at: string; actor: string;
  role: string; action: string; targetType: string; targetId: string;
  tenantId: string | null; severity: "INFO" | "WARN" | "CRIT";
};

export default function Page() {
  const { data: auditData, error: apiError } = useApi<(ApiAudit & { actor: string })[]>("/api/audit?limit=200");
  const [sev, setSev] = React.useState<"ALL" | "WARN" | "CRIT">("ALL");

  // Filter to only WARN and CRIT alerts, map from API format
  const rows: Audit[] | null = auditData
    ? auditData
      .filter((e) => e.severity !== "INFO")
      .map((a) => ({
        id: a.id,
        at: a.at,
        actor: a.actor,
        role: "operator",
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId ?? "",
        tenantId: null,
        severity: a.severity as "WARN" | "CRIT",
      }))
    : null;

  const filtered = rows ? (sev === "ALL" ? rows : rows.filter((r) => r.severity === sev)) : null;
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Command Center", "Alerts"]} title="Alerts" />
      {apiError && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{apiError.message}</div>}
      <Card>
        <CardHeader
          title="Operator Alerts"
          subtitle={filtered ? `${filtered.length} open` : "Loading…"}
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
                  <th className="p-2 text-left">Alert</th>
                  <th className="p-2 text-left">Actor</th>
                  <th className="p-2 text-left">Target</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2 text-fgdim">{new Date(e.at).toLocaleString()}</td>
                    <td className="p-2"><Badge tone={e.severity === "CRIT" ? "bad" : "warn"}>{e.severity}</Badge></td>
                    <td className="p-2"><Link href={`/alerts/${e.id}`} className="text-brand-400 hover:underline">{e.action}</Link></td>
                    <td className="p-2">{e.actor} <span className="text-fgdim">({e.role})</span></td>
                    <td className="p-2 text-fgdim">{e.targetType} · {e.targetId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="p-4 text-xs text-fgdim">{filtered ? "No open alerts." : "Loading…"}</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
