"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Notice = {
  id: string; tenantId: string;
  severity: "INFO" | "WARN" | "CRIT" | string;
  title: string; body: string; publishedAt: string;
};

export default function Page() {
  const [rows, setRows] = React.useState<Notice[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiGet<Notice[]>("/api/notices").then(setRows).catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  const crit = rows?.filter((n) => n.severity === "CRIT") ?? [];
  const warn = rows?.filter((n) => n.severity === "WARN") ?? [];
  const info = rows?.filter((n) => n.severity === "INFO") ?? [];

  return (
    <div className="portal-page portal-page-stack">
      <PageHeader crumbs={["Accounts", "Notices"]} title="Notices" subtitle="Broker notices, restrictions, and account-level alerts that require your attention." />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <div className="grid gap-2 md:grid-cols-3">
        <Stat label="Critical" value={crit.length} tone="bad" />
        <Stat label="Warnings" value={warn.length} tone="warn" />
        <Stat label="Info" value={info.length} tone="info" />
      </div>

      <Card>
        <CardHeader title="Active Notices" subtitle={rows ? `${rows.length} notices` : "Loading…"} />
        <CardBody className="p-0">
          {rows && rows.length > 0 ? (
            <ul className="divide-y divide-line text-xs">
              {rows.map((n) => (
                <li key={n.id} className="portal-list-item">
                  <Link href={`/accounts/notices/${n.id}`} className="flex-1">
                    <div className="font-medium text-brand-400 hover:underline">{n.title}</div>
                    <div className="mt-0.5 line-clamp-2 text-2xs text-fgdim">{n.body}</div>
                    <div className="mt-1 text-2xs text-fgdim">{new Date(n.publishedAt).toLocaleString()}</div>
                  </Link>
                  <Badge tone={n.severity === "CRIT" ? "bad" : n.severity === "WARN" ? "warn" : "info"}>{n.severity}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4 text-xs text-fgdim">{rows ? "No active notices." : "Loading…"}</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: "bad" | "warn" | "info" }) {
  return (
    <div className="portal-stat">
      <div className="flex items-center justify-between">
        <div className="text-2xs font-semibold uppercase tracking-wider text-fgdim">{label}</div>
        <Badge tone={tone}>{tone.toUpperCase()}</Badge>
      </div>
      <div className="mono-tab mt-1 text-xl font-semibold text-fg">{value}</div>
    </div>
  );
}
