"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataGrid } from "@/components/data/data-grid";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { auditEntries as mockAudit } from "@/lib/mock-data";
import { useApi } from "@/lib/use-api";
import { toAudit } from "@/lib/adapters";
import type { AuditEntry as ApiAudit } from "@/lib/api-types";
import type { AuditEntry } from "@/types";

export default function AuditPage() {
  const { data } = useApi<ApiAudit[]>("/api/audit?limit=200");
  const allAudit: AuditEntry[] = data ? data.map(toAudit) : mockAudit;
  const [fActor, setFActor] = React.useState("");
  const [fTarget, setFTarget] = React.useState("");
  const [fAction, setFAction] = React.useState("");
  const [active, setActive] = React.useState({ actor: "", target: "", action: "" });
  const auditEntries = allAudit.filter((e) => {
    if (active.actor && !e.actor.toLowerCase().includes(active.actor.toLowerCase())) return false;
    if (active.target && !e.target.toLowerCase().includes(active.target.toLowerCase())) return false;
    if (active.action && !e.action.toLowerCase().includes(active.action.toLowerCase())) return false;
    return true;
  });
  return (
    <div className="space-y-3">
      <PageHeader crumbs={["Governance", "Audit Trail"]} title="Audit Trail" />
      <Card>
        <CardHeader
          title="Audit Search"
          right={
            <div className="flex gap-2">
              <Input placeholder="Actor…" className="w-36" value={fActor} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFActor(e.target.value)} />
              <Input placeholder="Target…" className="w-40" value={fTarget} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFTarget(e.target.value)} />
              <Input placeholder="Action…" className="w-40" value={fAction} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFAction(e.target.value)} />
              <Button size="sm" onClick={() => setActive({ actor: fActor, target: fTarget, action: fAction })}>Search</Button>
            </div>
          }
        />
        <CardBody className="p-0">
          <DataGrid
            rows={auditEntries}
            columns={[
              { key: "id", header: "ID" },
              { key: "time", header: "Time" },
              { key: "actor", header: "Actor" },
              {
                key: "origin", header: "Origin", render: (r) => (
                  <Badge tone={r.origin === "AI" ? "brand" : "neutral"}>{r.origin}</Badge>
                ),
              },
              { key: "target", header: "Target" },
              { key: "action", header: "Action" },
              { key: "before", header: "Before" },
              { key: "after", header: "After" },
              { key: "reason", header: "Reason" },
              {
                key: "outcome", header: "Outcome", render: (r) => (
                  <Badge tone={r.outcome === "SUCCESS" ? "good" : r.outcome === "FAILED" ? "bad" : "warn"}>
                    {r.outcome}
                  </Badge>
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
    </div>
  );
}
