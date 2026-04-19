"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Incident = {
  id: string; title: string; service: string;
  severity: "SEV1" | "SEV2" | "SEV3";
  status: "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED";
  startedAt: string; resolvedAt: string | null;
  tenantsImpacted: number;
};

export default function Page() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [inc, setInc] = React.useState<Incident | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Incident>(`/api/incidents/${id}`).then(setInc).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  if (err && !inc) return <div className="p-4 text-bad">{err}</div>;
  if (!inc) return <div className="p-4 text-fgdim">Loading…</div>;

  const sevTone = inc.severity === "SEV1" ? "bad" : inc.severity === "SEV2" ? "warn" : "info";
  const statusTone = inc.status === "RESOLVED" ? "good" : inc.status === "MONITORING" ? "info" : "warn";
  const durationMs = (inc.resolvedAt ? new Date(inc.resolvedAt).getTime() : Date.now()) - new Date(inc.startedAt).getTime();
  const durationLabel = durationMs < 3600_000
    ? `${Math.round(durationMs / 60_000)}m`
    : `${Math.round(durationMs / 360_000) / 10}h`;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Command Center", "Alerts", inc.id.slice(0, 8)]}
        title={inc.title}
        actions={<Button size="sm" variant="outline" onClick={() => router.back()}>Back</Button>}
      />

      <div className="grid grid-cols-4 gap-2">
        <Stat label="Severity" value={<Badge tone={sevTone}>{inc.severity}</Badge>} />
        <Stat label="Status" value={<Badge tone={statusTone}>{inc.status}</Badge>} />
        <Stat label="Duration" value={durationLabel} />
        <Stat label="Tenants Impacted" value={inc.tenantsImpacted} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Incident" />
          <CardBody className="text-xs">
            <Row k="ID" v={inc.id} />
            <Row k="Service" v={inc.service} />
            <Row k="Started" v={new Date(inc.startedAt).toLocaleString()} />
            <Row k="Resolved" v={inc.resolvedAt ? new Date(inc.resolvedAt).toLocaleString() : "—"} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Response Runbook" subtitle="Provider incident response flow" />
          <CardBody className="text-xs text-fgdim">
            <ol className="list-inside list-decimal space-y-1">
              <li>Acknowledge — page on-call and open the service war room.</li>
              <li>Identify impact — confirm tenants affected via Health page.</li>
              <li>Mitigate — roll back last release or force failover on affected feed/LP.</li>
              <li>Communicate — publish a tenant notice to impacted brokers.</li>
              <li>Resolve — mark RESOLVED and attach post-incident review.</li>
            </ol>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded border border-line bg-ink-800 p-3">
      <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">{label}</div>
      <div className="mono-tab mt-1 text-lg font-semibold text-fg">{value}</div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-1 last:border-none">
      <span className="text-fgdim">{k}</span>
      <span className="mono-tab">{v}</span>
    </div>
  );
}
