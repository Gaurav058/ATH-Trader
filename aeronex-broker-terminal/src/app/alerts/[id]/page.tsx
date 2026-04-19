"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Audit = {
  id: string; at: string; actorLabel: string;
  role: string; action: string; targetType: string; targetId: string;
  tenantId: string | null; severity: "INFO" | "WARN" | "CRIT";
};

export default function RestrictionDetailPage() {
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
  const targetLink =
    e.targetType === "ACCOUNT" ? `/accounts/${e.targetId}` :
    e.targetType === "CLIENT"  ? `/clients/${e.targetId}`  :
    e.targetType === "TRADE"   ? `/trades/${e.targetId}`   : null;

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Alerts", "Restriction", e.id.slice(0, 8)]}
        title={e.action}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <Card>
        <CardHeader
          title={<span className="flex items-center gap-2"><Badge tone={tone}>{e.severity}</Badge>{e.action}</span>}
          subtitle={`Raised ${new Date(e.at).toLocaleString()}`}
        />
        <CardBody className="text-xs">
          <Row k="Entry ID" v={e.id} />
          <Row k="Target" v={targetLink ? <Link className="text-brand-400 hover:underline" href={targetLink}>{e.targetType} · {e.targetId}</Link> : `${e.targetType} · ${e.targetId}`} />
          <Row k="Actor" v={e.actorLabel} />
          <Row k="Role" v={e.role} />
          <Row k="Tenant" v={e.tenantId ?? "—"} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Next Steps" />
        <CardBody className="text-xs text-fgdim">
          <ol className="list-inside list-decimal space-y-1">
            <li>Open the linked target above to review current state.</li>
            <li>If action is required, apply the appropriate Freeze / Restrict / Unfreeze from the target workspace.</li>
            <li>Document the rationale in the reason field — it lands in the audit trail.</li>
          </ol>
        </CardBody>
      </Card>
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
