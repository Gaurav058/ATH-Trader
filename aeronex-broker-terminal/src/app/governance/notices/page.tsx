"use client";
import * as React from "react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/use-api";

type Notice = {
  id: string; title: string; body: string;
  channel: string; priority: string;
  createdAt: string;
};

export default function NoticesPage() {
  const { data } = useApi<Notice[]>("/api/notices?limit=100");
  const notices = data ?? [];

  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={["Governance", "Notices"]} title="Notices & Announcements" />
      <Card>
        <CardHeader title={`${notices.length} notices`} />
        <CardBody className="p-0">
          {notices.length === 0 ? (
            <div className="p-4 text-xs text-fgdim">No notices yet.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-line text-2xs uppercase tracking-wider text-fgdim">
                <tr>
                  <th className="p-2 text-left">Title</th>
                  <th className="p-2 text-left">Channel</th>
                  <th className="p-2 text-left">Priority</th>
                  <th className="p-2 text-left">Created</th>
                </tr>
              </thead>
              <tbody>
                {notices.map((n) => (
                  <tr key={n.id} className="border-b border-line last:border-none hover:bg-ink-800">
                    <td className="p-2">{n.title}</td>
                    <td className="p-2"><Badge tone="neutral">{n.channel}</Badge></td>
                    <td className="p-2"><Badge tone={n.priority === "HIGH" ? "bad" : n.priority === "MEDIUM" ? "warn" : "info"}>{n.priority}</Badge></td>
                    <td className="p-2 text-fgdim">{n.createdAt?.replace("T", " ").slice(0, 16)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
