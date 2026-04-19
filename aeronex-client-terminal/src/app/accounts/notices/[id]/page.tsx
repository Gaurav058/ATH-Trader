"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, ApiError } from "@/lib/api-client";

type Notice = {
  id: string; tenantId: string; severity: string;
  title: string; body: string; publishedAt: string;
};

export default function RestrictionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [n, setN] = React.useState<Notice | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Notice>(`/api/notices/${id}`)
      .then(setN)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, [id]);

  if (err) return <div className="p-4 text-bad">{err}</div>;
  if (!n) return <div className="p-4 text-fgdim">Loading…</div>;

  const tone = n.severity === "CRIT" ? "bad" : n.severity === "WARN" ? "warn" : "info";

  return (
    <div className="space-y-3 p-4">
      <PageHeader
        crumbs={["Accounts", "Notices", n.id]}
        title={n.title}
        actions={<Button variant="outline" onClick={() => router.back()}>Back</Button>}
      />
      <Card>
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              <Badge tone={tone}>{n.severity}</Badge>
              {n.title}
            </span>
          }
          subtitle={`Published ${new Date(n.publishedAt).toLocaleString()}`}
        />
        <CardBody>
          <div className="whitespace-pre-wrap text-sm text-fg">{n.body}</div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Resolution Steps" />
        <CardBody className="text-xs text-fgdim">
          <ol className="list-inside list-decimal space-y-1">
            <li>Review the notice details above carefully.</li>
            <li>Check if your account status has changed on the Accounts page.</li>
            <li>Contact support via the Support → Tickets page if action is required.</li>
            <li>Monitor this notice for updates from your broker.</li>
          </ol>
        </CardBody>
      </Card>
    </div>
  );
}
