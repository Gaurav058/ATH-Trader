"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Audit = {
  id: string; at: string; actorUserId: string | null; actorLabel: string;
  role: string; action: string; targetType: string; targetId: string;
  tenantId: string | null; severity: "INFO" | "WARN" | "CRIT";
  payload: unknown;
  actor: { id: string; email: string; name: string; role: string; realm: string } | null;
};

export default function RiskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [e, setE] = React.useState<Audit | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Audit>(`/api/audit/${id}`).then(setE).catch((x) => setErr(x instanceof ApiError ? x.message : "Load failed"));
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!e) return <div className="p-4 text-fgdim">Loading…</div>;

  const tone = e.severity === "CRIT" ? "bad" : e.severity === "WARN" ? "warn" : "info";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Risk", "Dealer / Admin Log", e.id.slice(0, 8)]}
        title={e.action}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Severity" value={<Badge tone={tone}>{e.severity}</Badge>} />
        <Stat label="Target" value={`${e.targetType} · ${e.targetId}`} />
        <Stat label="Actor" value={e.actor?.email ?? e.actorLabel} />
        <Stat label="When" value={new Date(e.at).toLocaleString()} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Event" />
          <CardBody className="text-xs">
            <Row k="Entry ID" v={e.id} />
            <Row k="Action" v={e.action} />
            <Row k="Target Type" v={e.targetType} />
            <Row k="Target ID" v={e.targetId} />
            <Row k="Role" v={e.role} />
            <Row k="Tenant" v={e.tenantId ?? "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Payload" subtitle="Raw state snapshot" />
          <CardBody>
            <pre className="max-h-80 overflow-auto rounded border border-line bg-ink-900 p-2 text-2xs text-fg">
              {e.payload ? JSON.stringify(e.payload, null, 2) : "—"}
            </pre>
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
