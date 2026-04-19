"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Ticket = {
  id: string; tenantId: string; category: string; module: string;
  priority: "P1" | "P2" | "P3" | "P4"; severity: string;
  status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "WAITING" | "RESOLVED";
  assignee: string | null; sla: "ON_TRACK" | "DUE_SOON" | "BREACHED";
  createdAt: string; firstResponseDue: string | null; resolutionDue: string | null;
};

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [t, setT] = React.useState<Ticket | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Ticket>(`/api/tickets/${id}`)
      .then(setT)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!t) return <div className="p-4 text-fgdim">Loading…</div>;

  const slaTone = t.sla === "ON_TRACK" ? "good" : t.sla === "DUE_SOON" ? "warn" : "bad";
  const statusTone = t.status === "RESOLVED" ? "neutral" : t.status === "WAITING" ? "warn" : "brand";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Support", "Tickets", t.id]}
        title={`Ticket · ${t.category}`}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="Status" value={<Badge tone={statusTone}>{t.status}</Badge>} />
        <Stat label="Priority" value={<Badge tone={t.priority === "P1" ? "bad" : t.priority === "P2" ? "warn" : "neutral"}>{t.priority}</Badge>} />
        <Stat label="SLA" value={<Badge tone={slaTone}>{t.sla.replace("_", " ")}</Badge>} />
        <Stat label="Assignee" value={t.assignee ?? "—"} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader title="Ticket" />
          <CardBody className="text-xs">
            <Row k="ID" v={t.id} />
            <Row k="Category" v={t.category} />
            <Row k="Module" v={t.module} />
            <Row k="Severity" v={t.severity} />
            <Row k="Created" v={new Date(t.createdAt).toLocaleString()} />
            <Row k="First Response Due" v={t.firstResponseDue ? new Date(t.firstResponseDue).toLocaleString() : "—"} />
            <Row k="Resolution Due" v={t.resolutionDue ? new Date(t.resolutionDue).toLocaleString() : "—"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Conversation" subtitle="Thread module arrives in a later pass." />
          <CardBody>
            <div className="rounded border border-dashed border-line bg-ink-900 p-6 text-center text-xs text-fgdim">
              Message thread · attachments · agent notes will mount here.
            </div>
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
