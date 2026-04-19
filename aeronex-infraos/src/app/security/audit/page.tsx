"use client";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DataGrid, type Column } from "@/components/data/data-grid";
import { audit as mockAudit } from "@/lib/mock-data";
import type { AuditEntry } from "@/types";
import * as React from "react";
import { useApi } from "@/lib/use-api";
import { toAudit } from "@/lib/adapters";
import type { AuditEntry as ApiAudit } from "@/lib/api-types";

export default function Page() {
  const [q, setQ] = React.useState("");
  const { data } = useApi<ApiAudit[]>("/api/audit?limit=200");
  const audit: AuditEntry[] = data ? data.map(toAudit) : mockAudit;
  const rows = audit.filter(a =>
    [a.actor, a.action, a.target, a.role].some(v => v.toLowerCase().includes(q.toLowerCase()))
  );
  const columns: Column<AuditEntry>[] = [
    { key: "at", header: "When", render: (a) => <span className="mono-tab text-2xs">{a.at}</span> },
    { key: "actor", header: "Actor", render: (a) => <div><div>{a.actor}</div><div className="text-2xs text-fgdim">{a.role}</div></div> },
    { key: "action", header: "Action", render: (a) => a.action },
    { key: "target", header: "Target", render: (a) => <span className="mono-tab">{a.target}</span> },
    { key: "severity", header: "Severity", render: (a) => <Badge tone={a.severity === "CRIT" ? "bad" : a.severity === "WARN" ? "warn" : "info"}>{a.severity}</Badge> },
  ];
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Security & Governance","Audit Logs"]} title="Audit Logs" />
      <Card>
        <CardHeader title="Event Stream" right={<Badge tone="info">Immutable · append-only</Badge>} />
        <CardBody className="space-y-3">
          <Input placeholder="Search actor, action, target…" value={q} onChange={(e) => setQ(e.target.value)} className="w-[320px]" />
          <DataGrid rows={rows} columns={columns} />
        </CardBody>
      </Card>
    </div>
  );
}
