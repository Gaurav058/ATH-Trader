"use client";
import * as React from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiGet, ApiError } from "@/lib/api-client";

type Notice = {
  id: string;
  severity: "INFO" | "WARN" | "CRIT";
  subject: string;
  body: string;
  createdAt: string;
  acknowledgedAt?: string | null;
};

export default function Page() {
  const [rows, setRows] = React.useState<Notice[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [active, setActive] = React.useState<Notice | null>(null);

  React.useEffect(() => {
    apiGet<Notice[]>("/api/notices?limit=100")
      .then((r) => { setRows(r); if (r.length > 0) setActive(r[0]); })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Load failed"));
  }, []);

  return (
    <div className="portal-page portal-page-stack">
      <PageHeader crumbs={["Support", "Messages"]} title="Emails" subtitle="Read broker communications and route replies through support tickets when action is required." />
      {err && <div className="rounded border border-bad/40 bg-bad/10 p-2 text-bad">{err}</div>}

      <div className="grid gap-3 xl:grid-cols-[320px,1fr]">
        <Card>
          <CardHeader title="Inbox" subtitle={rows ? `${rows.length} messages` : "Loading…"} />
          <CardBody className="p-0">
            {rows && rows.length > 0 ? (
              <ul className="divide-y divide-line text-xs">
                {rows.map((n) => (
                  <li key={n.id}
                      onClick={() => setActive(n)}
                      className={"portal-list-item cursor-pointer " + (active?.id === n.id ? "bg-ink-800" : "")}> 
                    <div className="flex items-center justify-between">
                      <span className="font-medium truncate max-w-[180px]">{n.subject}</span>
                      <Badge tone={n.severity === "CRIT" ? "bad" : n.severity === "WARN" ? "warn" : "info"}>{n.severity}</Badge>
                    </div>
                    <div className="mt-0.5 text-2xs text-fgdim">{new Date(n.createdAt).toLocaleString()}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 text-xs text-fgdim">{rows ? "No messages." : "Loading…"}</div>
            )}
          </CardBody>
        </Card>

        <Card>
          {active ? (
            <>
              <CardHeader
                title={active.subject}
                subtitle={<span className="text-2xs">{new Date(active.createdAt).toLocaleString()}</span>}
                right={<Badge tone={active.severity === "CRIT" ? "bad" : active.severity === "WARN" ? "warn" : "info"}>{active.severity}</Badge>}
              />
              <CardBody className="text-xs whitespace-pre-wrap">
                {active.body}
                <div className="mt-4 border-t border-line pt-2 text-2xs text-fgdim">
                  Need to reply? Broker-facing messages route through tickets —{" "}
                  <Link href="/support/tickets" className="text-brand-400 hover:underline">open a support ticket</Link>.
                </div>
              </CardBody>
            </>
          ) : (
            <CardBody className="text-xs text-fgdim">Select a message to view.</CardBody>
          )}
        </Card>
      </div>
    </div>
  );
}
